const express = require('express'), bcrypt = require('bcryptjs'), path = require('path'), fs = require('fs');
const rateLimit = require('express-rate-limit');
const pool = require('./db');
const { issue, destroy, requireAdmin, log } = require('./auth');
const { upload, remove, rel, verify, ROOT } = require('./upload');

const api = express.Router();
const wrap = fn => (req, res, next) => fn(req, res, next).catch(next);
const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const dummyHash = bcrypt.hashSync('timing-guard', 12);

/* ---------- AUTH ---------- */
const authLimit = rateLimit({ windowMs: 15 * 60e3, max: 20, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many attempts. Try again later.' } });

api.post('/auth/register', authLimit, wrap(async (req, res) => {
  const { full_name, email, password, role } = req.body || {};
  if (!full_name || full_name.trim().length < 2) return bad(res, 'Enter your full name.');
  if (!EMAIL.test(email || '')) return bad(res, 'Enter a valid email.');
  if (!password || password.length < 8 || password.length > 128) return bad(res, 'Password must be 8 to 128 characters.');
  if (!['student', 'teacher'].includes(role)) return bad(res, 'Choose student or teacher.'); // admin can never self-register
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [u] = await conn.query('INSERT INTO users(full_name,email,password_hash) VALUES (?,?,?)',
      [full_name.trim(), email.toLowerCase(), await bcrypt.hash(password, 12)]);
    await conn.query('INSERT INTO user_roles(user_id,role_id) SELECT ?, id FROM roles WHERE name=?', [u.insertId, role]);
    await conn.commit();
    await issue(req, res, u.insertId);
    res.status(201).json({ user: { id: u.insertId, full_name: full_name.trim(), email: email.toLowerCase(), roles: [role] } });
  } catch (e) {
    await conn.rollback();
    if (e.code === 'ER_DUP_ENTRY') return bad(res, 'That email is already registered.', 409);
    throw e;
  } finally { conn.release(); }
}));

api.post('/auth/login', authLimit, wrap(async (req, res) => {
  const { email, password } = req.body || {};
  if (!EMAIL.test(email || '') || !password || password.length > 128) return bad(res, 'Enter your email and password.');
  const [rows] = await pool.query('SELECT id,password_hash,is_active FROM users WHERE email=?', [email.toLowerCase()]);
  const u = rows[0];
  const ok = await bcrypt.compare(password, u ? u.password_hash : dummyHash); // same cost whether or not the email exists
  if (!u || !ok || !u.is_active) return bad(res, 'Incorrect email or password.', 401);
  await pool.query('UPDATE users SET last_login_at=NOW() WHERE id=?', [u.id]);
  await issue(req, res, u.id);
  const [[me]] = await pool.query(`SELECT u.id,u.full_name,u.email,GROUP_CONCAT(r.name) roles FROM users u
    LEFT JOIN user_roles ur ON ur.user_id=u.id LEFT JOIN roles r ON r.id=ur.role_id WHERE u.id=? GROUP BY u.id`, [u.id]);
  res.json({ user: { ...me, roles: (me.roles || '').split(',').filter(Boolean) } });
}));

api.post('/auth/logout', wrap(async (req, res) => { await destroy(req, res); res.json({ ok: true }); }));
api.get('/auth/me', (req, res) => res.json({ user: req.user || null }));

/* ---------- PUBLIC ---------- */
let maint = { on: false, t: 0 }; // cached 5s so this check is not a DB query on every request
api.use(['/resources','/content'], wrap(async (req, res, next) => {
  if (Date.now() - maint.t > 5000) {
    const [[m]] = await pool.query("SELECT setting_value v FROM site_settings WHERE setting_key='maintenance_mode'");
    maint = { on: !!m && m.v === '1', t: Date.now() };
  }
  if (maint.on && !req.user?.roles.includes('admin')) return bad(res, 'The site is under maintenance. Please check back soon.', 503);
  next();
}));
const PUB_SELECT = `SELECT r.id,r.title,r.description,r.class_label AS cls,r.pages,r.featured,(r.file_path IS NOT NULL) AS hasFile,
  c.slug AS cat,s.name AS subject,l.slug AS level
  FROM resources r JOIN resource_categories c ON c.id=r.category_id
  JOIN subjects s ON s.id=r.subject_id JOIN education_levels l ON l.id=r.level_id`;

api.get('/filters', wrap(async (_req, res) => {
  res.set('Cache-Control', 'public, max-age=30');
  const [levels] = await pool.query('SELECT id,slug,name,tagline,class_range FROM education_levels ORDER BY sort_order');
  const [categories] = await pool.query('SELECT id,slug,name FROM resource_categories ORDER BY sort_order');
  const [subjects] = await pool.query('SELECT id,name,level_id FROM subjects ORDER BY name');
  res.json({ levels, categories, subjects });
}));

api.get('/resources', wrap(async (req, res) => {
  const { category, level, q } = req.query;
  const page = Math.max(1, parseInt(req.query.page, 10) || 1), limit = Math.min(100, parseInt(req.query.limit, 10) || 50);
  const where = ["r.status='published'"], args = [];
  if (category) { where.push('c.slug=?'); args.push(category); }
  if (level) { where.push('l.slug=?'); args.push(level); }
  if (req.query.featured === '1') where.push('r.featured=1');
  if (q) { where.push('(r.title LIKE ? OR s.name LIKE ? OR r.topic LIKE ? OR r.class_label LIKE ? OR c.name LIKE ?)'); args.push(...Array(5).fill(`%${String(q).slice(0, 100)}%`)); }
  const [rows] = await pool.query(`${PUB_SELECT} WHERE ${where.join(' AND ')} ORDER BY r.published_at DESC, r.id DESC LIMIT ? OFFSET ?`, [...args, limit, (page - 1) * limit]);
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) total FROM resources r JOIN resource_categories c ON c.id=r.category_id
    JOIN subjects s ON s.id=r.subject_id JOIN education_levels l ON l.id=r.level_id WHERE ${where.join(' AND ')}`, args);
  res.json({ data: rows.map(r => ({ ...r, hasFile: !!r.hasFile, featured: !!r.featured })), page, limit, total });
}));

api.get('/resources/:id', wrap(async (req, res) => { // public detail (published only)
  const [r] = await pool.query(`${PUB_SELECT} WHERE r.id=? AND r.status='published'`, [req.params.id]);
  if (!r[0]) return bad(res, 'Resource not found.', 404);
  res.json({ ...r[0], hasFile: !!r[0].hasFile, featured: !!r[0].featured });
}));

const viewLimit = rateLimit({ windowMs: 60e3, max: 60, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many requests.' } });
api.post('/resources/:id/view', viewLimit, wrap(async (req, res) => {
  const [r] = await pool.query("SELECT id FROM resources WHERE id=? AND status='published'", [req.params.id]);
  if (!r[0]) return bad(res, 'Not found.', 404);
  await pool.query('INSERT INTO resource_views(resource_id,user_id) VALUES (?,?)', [r[0].id, req.user?.id ?? null]);
  await pool.query('UPDATE resources SET view_count=view_count+1 WHERE id=?', [r[0].id]);
  res.json({ ok: true });
}));

// Downloads require a signed-in user. Checked on the server, so copying a URL or editing the page cannot bypass it.
const needLogin = (req, res, next) => req.user ? next() : res.status(401).json({ error: 'Sign in to download this resource.', code: 'AUTH_REQUIRED' });
api.get('/resources/:id/download', needLogin, wrap(async (req, res) => {
  const [r] = await pool.query("SELECT id,file_path,file_name FROM resources WHERE id=? AND status='published' AND file_path IS NOT NULL", [req.params.id]);
  if (!r[0]) return bad(res, 'Not found.', 404);
  const full = path.join(ROOT, r[0].file_path);
  if (!full.startsWith(ROOT + path.sep) || !fs.existsSync(full)) return bad(res, 'File is unavailable.', 404);
  await pool.query('INSERT INTO resource_downloads(resource_id,user_id) VALUES (?,?)', [r[0].id, req.user?.id ?? null]);
  await pool.query('UPDATE resources SET download_count=download_count+1 WHERE id=?', [r[0].id]);
  res.download(full, r[0].file_name || path.basename(full));
}));

/* ---------- ADMIN: RESOURCES ---------- */
const admin = express.Router();
admin.use(requireAdmin);

const ADMIN_SELECT = `SELECT r.*,c.name AS category_name,s.name AS subject_name,l.name AS level_name
  FROM resources r JOIN resource_categories c ON c.id=r.category_id JOIN subjects s ON s.id=r.subject_id JOIN education_levels l ON l.id=r.level_id`;
const toBool = v => v === true || v === 'true' || v === '1' || v === 1 || v === 'on';

function parseResource(b, partial) {
  const o = {}, err = [];
  const str = (k, max, req) => { if (b[k] !== undefined) { const v = String(b[k]).trim(); if (req && !v) err.push(`${k} is required`); if (v.length > max) err.push(`${k} is too long`); o[k] = v || null; } else if (req && !partial) err.push(`${k} is required`); };
  const num = (k, req) => { if (b[k] !== undefined && b[k] !== '') { const n = parseInt(b[k], 10); if (!(n > 0)) err.push(`${k} is invalid`); o[k] = n; } else if (req && !partial) err.push(`${k} is required`); };
  str('title', 200, true); str('description', 5000); str('class_label', 40, true); str('topic', 200); str('academic_year', 20); str('author', 120);
  num('category_id', true); num('level_id', true); num('subject_id', true); num('pages');
  if (b.status !== undefined) { if (!['draft', 'published'].includes(b.status)) err.push('status must be draft or published'); else o.status = b.status; }
  if (b.featured !== undefined) o.featured = toBool(b.featured) ? 1 : 0;
  return { o, err };
}
const cleanup = req => { for (const f of Object.values(req.files || {}).flat()) remove(rel(f)); };
const withUpload = (req, res, next) => upload(req, res, async e => {
  if (e) return bad(res, e.code === 'LIMIT_FILE_SIZE' ? `File is too large (limit ${process.env.MAX_UPLOAD_MB || 50} MB).` : e.message);
  const msg = await verify(req.files).catch(() => 'Could not read the uploaded file.');
  if (msg) { cleanup(req); return bad(res, msg); }
  next();
});

// Subject must belong to the chosen level so filters stay consistent.
async function checkSubject(o, current) {
  const subject = o.subject_id ?? current?.subject_id, level = o.level_id ?? current?.level_id;
  const [s] = await pool.query('SELECT id FROM subjects WHERE id=? AND level_id=?', [subject, level]);
  return !!s[0];
}

admin.get('/resources', wrap(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1), limit = Math.min(100, parseInt(req.query.limit, 10) || 20);
  const where = ['1=1'], args = [];
  for (const [qk, col] of [['category', 'r.category_id'], ['level', 'r.level_id'], ['subject', 'r.subject_id']]) if (req.query[qk]) { where.push(`${col}=?`); args.push(req.query[qk]); }
  if (['draft', 'published'].includes(req.query.status)) { where.push('r.status=?'); args.push(req.query.status); }
  if (req.query.q) { where.push('(r.title LIKE ? OR r.topic LIKE ? OR r.author LIKE ?)'); args.push(...Array(3).fill(`%${req.query.q}%`)); }
  const [rows] = await pool.query(`${ADMIN_SELECT} WHERE ${where.join(' AND ')} ORDER BY r.created_at DESC LIMIT ? OFFSET ?`, [...args, limit, (page - 1) * limit]);
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) total FROM resources r WHERE ${where.join(' AND ')}`, args);
  res.json({ data: rows.map(({ file_path, thumbnail_path, ...r }) => ({ ...r, hasFile: !!file_path, hasThumbnail: !!thumbnail_path })), page, limit, total });
}));

admin.get('/resources/:id', wrap(async (req, res) => {
  const [r] = await pool.query(`${ADMIN_SELECT} WHERE r.id=?`, [req.params.id]);
  if (!r[0]) return bad(res, 'Resource not found.', 404);
  const { file_path, thumbnail_path, ...rest } = r[0];
  res.json({ ...rest, hasFile: !!file_path, hasThumbnail: !!thumbnail_path });
}));

admin.post('/resources', withUpload, wrap(async (req, res) => {
  const { o, err } = parseResource(req.body || {}, false);
  if (err.length) { cleanup(req); return bad(res, err.join('; ')); }
  if (!(await checkSubject(o))) { cleanup(req); return bad(res, 'That subject does not belong to the chosen education level.'); }
  const f = req.files?.file?.[0], t = req.files?.thumbnail?.[0];
  o.status = o.status || 'draft';
  try {
    const [r] = await pool.query('INSERT INTO resources SET ?, file_path=?, file_name=?, file_size=?, thumbnail_path=?, uploaded_by=?, published_at=?',
      [o, rel(f), f?.originalname ?? null, f?.size ?? null, rel(t), req.user.id, o.status === 'published' ? new Date() : null]);
    log(req, 'resource.create', 'resource', r.insertId, o.title);
    res.status(201).json({ id: r.insertId });
  } catch (e) { cleanup(req); throw e; }
}));

admin.put('/resources/:id', withUpload, wrap(async (req, res) => {
  const [cur] = await pool.query('SELECT * FROM resources WHERE id=?', [req.params.id]);
  if (!cur[0]) { cleanup(req); return bad(res, 'Resource not found.', 404); }
  const { o, err } = parseResource(req.body || {}, true);
  if (err.length) { cleanup(req); return bad(res, err.join('; ')); }
  if (!(await checkSubject(o, cur[0]))) { cleanup(req); return bad(res, 'That subject does not belong to the chosen education level.'); }
  const f = req.files?.file?.[0], t = req.files?.thumbnail?.[0];
  const set = { ...o };
  if (f) Object.assign(set, { file_path: rel(f), file_name: f.originalname, file_size: f.size });
  if (t) set.thumbnail_path = rel(t);
  if (o.status === 'published' && cur[0].status !== 'published') set.published_at = new Date();
  if (!Object.keys(set).length) return bad(res, 'Nothing to update.');
  try {
    await pool.query('UPDATE resources SET ? WHERE id=?', [set, cur[0].id]);
    if (f) remove(cur[0].file_path);
    if (t) remove(cur[0].thumbnail_path);
    log(req, 'resource.update', 'resource', cur[0].id, Object.keys(set).join(','));
    res.json({ ok: true });
  } catch (e) { cleanup(req); throw e; }
}));

admin.patch('/resources/:id/status', wrap(async (req, res) => {
  const { status } = req.body || {};
  if (!['draft', 'published'].includes(status)) return bad(res, 'status must be draft or published.');
  const [r] = await pool.query('UPDATE resources SET status=?, published_at=IF(?="published" AND published_at IS NULL, NOW(), published_at) WHERE id=?', [status, status, req.params.id]);
  if (!r.affectedRows) return bad(res, 'Resource not found.', 404);
  log(req, `resource.${status}`, 'resource', +req.params.id);
  res.json({ ok: true });
}));

admin.delete('/resources/:id', wrap(async (req, res) => {
  const [cur] = await pool.query('SELECT file_path,thumbnail_path,title FROM resources WHERE id=?', [req.params.id]);
  if (!cur[0]) return bad(res, 'Resource not found.', 404);
  await pool.query('DELETE FROM resources WHERE id=?', [req.params.id]); // views/downloads/comments cascade
  remove(cur[0].file_path); remove(cur[0].thumbnail_path);              // files removed only after the DB row is gone
  log(req, 'resource.delete', 'resource', +req.params.id, cur[0].title);
  res.json({ ok: true });
}));

require('./admin')(api, admin, { wrap, bad, EMAIL });
api.use('/admin', admin);
module.exports = api;
