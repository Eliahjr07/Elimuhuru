// Phase 2: admin endpoints + public content/feedback. Mounted from routes.js.
const express = require('express'), bcrypt = require('bcryptjs'), rateLimit = require('express-rate-limit');
const pool = require('./db');
const { log } = require('./auth');

module.exports = (api, admin, { wrap, bad, EMAIL }) => {
  const slugify = s => String(s).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const SETTING_KEYS = ['site_name', 'site_description', 'maintenance_mode', 'contact_email', 'contact_phone', 'contact_address'];
  const getSettings = async () => Object.fromEntries((await pool.query('SELECT setting_key k,setting_value v FROM site_settings'))[0].map(r => [r.k, r.v]));

  /* ----- generic CRUD for simple tables (table/column names are constants, never user input) ----- */
  function crud(path, table, cols, required, order) {
    const r = express.Router();
    const pick = b => { const o = {}; for (const c of cols) if (b[c] !== undefined) o[c] = b[c] === '' ? null : b[c]; return o; };
    r.get('/', wrap(async (_q, s) => s.json({ data: (await pool.query(`SELECT * FROM ${table} ORDER BY ${order}`))[0] })));
    r.post('/', wrap(async (q, s) => {
      const o = pick(q.body || {});
      if (cols.includes('slug') && !o.slug && o.name) o.slug = slugify(o.name);
      const miss = required.filter(c => o[c] == null); if (miss.length) return bad(s, `Required: ${miss.join(', ')}`);
      const [x] = await pool.query(`INSERT INTO ${table} SET ?`, [o]); log(q, `${table}.create`, table, x.insertId); s.status(201).json({ id: x.insertId });
    }));
    r.put('/:id', wrap(async (q, s) => {
      const o = pick(q.body || {}); if (!Object.keys(o).length) return bad(s, 'Nothing to update.');
      for (const c of required) if (c in o && o[c] == null) return bad(s, `${c} is required`);
      const [x] = await pool.query(`UPDATE ${table} SET ? WHERE id=?`, [o, q.params.id]);
      if (!x.affectedRows) return bad(s, 'Not found.', 404); log(q, `${table}.update`, table, +q.params.id); s.json({ ok: true });
    }));
    r.delete('/:id', wrap(async (q, s) => {
      const [x] = await pool.query(`DELETE FROM ${table} WHERE id=?`, [q.params.id]);
      if (!x.affectedRows) return bad(s, 'Not found.', 404); log(q, `${table}.delete`, table, +q.params.id); s.json({ ok: true });
    }));
    admin.use(path, r);
  }
  crud('/levels', 'education_levels', ['slug', 'name', 'tagline', 'class_range', 'sort_order'], ['slug', 'name'], 'sort_order,id');
  crud('/categories', 'resource_categories', ['slug', 'name', 'sort_order'], ['slug', 'name'], 'sort_order,id');
  crud('/subjects', 'subjects', ['name', 'level_id'], ['name', 'level_id'], 'level_id,name');
  crud('/faqs', 'faqs', ['question', 'answer', 'sort_order', 'is_published'], ['question', 'answer'], 'sort_order,id');
  crud('/announcements', 'announcements', ['title', 'body', 'is_notice', 'is_published'], ['title'], 'id DESC');

  /* ----- dashboard ----- */
  const series = async (table, extra = '') => {
    const [rows] = await pool.query(`SELECT DATE_FORMAT(created_at,'%Y-%m-%d') d,COUNT(*) n FROM ${table} WHERE created_at>=CURDATE()-INTERVAL 29 DAY ${extra} GROUP BY d`);
    const m = Object.fromEntries(rows.map(r => [r.d, r.n])), out = [];
    for (let i = 29; i >= 0; i--) { const d = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10); out.push([d.slice(5), m[d] || 0]); }
    return out;
  };
  admin.get('/stats', wrap(async (_q, s) => {
    const [[c]] = await pool.query(`SELECT
      (SELECT COUNT(*) FROM users) users,
      (SELECT COUNT(*) FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE r.name='student') students,
      (SELECT COUNT(*) FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE r.name='teacher') teachers,
      (SELECT COUNT(*) FROM resources) resources,
      (SELECT COUNT(*) FROM resources WHERE status='published') published,
      (SELECT COUNT(*) FROM resources WHERE status='draft') drafts,
      (SELECT COUNT(*) FROM resource_downloads) downloads,
      (SELECT COUNT(*) FROM resource_views) views,
      (SELECT COUNT(*) FROM feedback WHERE is_read=0) unread_feedback`);
    const [recentRes] = await pool.query('SELECT id,title,status,created_at FROM resources ORDER BY created_at DESC LIMIT 5');
    const [recentUsers] = await pool.query('SELECT id,full_name,email,created_at FROM users ORDER BY created_at DESC LIMIT 5');
    const [top] = await pool.query('SELECT id,title,download_count FROM resources ORDER BY download_count DESC,id LIMIT 5');
    const [byCat] = await pool.query('SELECT c.name,COUNT(r.id) n FROM resource_categories c LEFT JOIN resources r ON r.category_id=c.id GROUP BY c.id ORDER BY n DESC');
    s.json({ counts: c, recentRes, recentUsers, top, byCat: byCat.map(r => [r.name, r.n]),
      trends: { users: await series('users'), uploads: await series('resources'), downloads: await series('resource_downloads') } });
  }));

  /* ----- featured toggle ----- */
  admin.patch('/resources/:id/featured', wrap(async (q, s) => {
    const [x] = await pool.query('UPDATE resources SET featured=? WHERE id=?', [q.body?.featured ? 1 : 0, q.params.id]);
    if (!x.affectedRows) return bad(s, 'Not found.', 404); log(q, 'resource.featured', 'resource', +q.params.id); s.json({ ok: true });
  }));

  /* ----- users ----- */
  const U_SEL = `SELECT u.id,u.full_name,u.email,u.is_active,u.created_at,u.last_login_at,MAX(r.name) role,
    (SELECT COUNT(*) FROM resources WHERE uploaded_by=u.id) uploads,(SELECT COUNT(*) FROM resource_downloads WHERE user_id=u.id) downloads
    FROM users u LEFT JOIN user_roles ur ON ur.user_id=u.id LEFT JOIN roles r ON r.id=ur.role_id`;
  admin.get('/users', wrap(async (q, s) => {
    const page = Math.max(1, +q.query.page || 1), limit = 20, where = ['1=1'], a = [];
    if (q.query.q) { where.push('(u.full_name LIKE ? OR u.email LIKE ? OR u.id=?)'); a.push(`%${q.query.q}%`, `%${q.query.q}%`, +q.query.q || 0); }
    if (['admin', 'teacher', 'student'].includes(q.query.role)) { where.push('EXISTS(SELECT 1 FROM user_roles x JOIN roles y ON y.id=x.role_id WHERE x.user_id=u.id AND y.name=?)'); a.push(q.query.role); }
    const [rows] = await pool.query(`${U_SEL} WHERE ${where.join(' AND ')} GROUP BY u.id ORDER BY u.created_at DESC LIMIT ? OFFSET ?`, [...a, limit, (page - 1) * limit]);
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) total FROM users u WHERE ${where.join(' AND ')}`, a);
    s.json({ data: rows, page, limit, total });
  }));
  async function setRole(conn, id, role) {
    await conn.query('DELETE FROM user_roles WHERE user_id=?', [id]);
    await conn.query('INSERT INTO user_roles(user_id,role_id) SELECT ?,id FROM roles WHERE name=?', [id, role]);
  }
  admin.post('/users', wrap(async (q, s) => { // secure way to create additional administrators (or any role)
    const { full_name, email, password, role } = q.body || {};
    if (!full_name || !EMAIL.test(email || '') || !password || password.length < 10) return bad(s, 'Name, valid email and a password of 10+ characters are required.');
    if (!['admin', 'teacher', 'student'].includes(role)) return bad(s, 'Invalid role.');
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [u] = await conn.query('INSERT INTO users(full_name,email,password_hash) VALUES (?,?,?)', [full_name.trim(), email.toLowerCase(), await bcrypt.hash(password, 12)]);
      await setRole(conn, u.insertId, role); await conn.commit(); log(q, 'user.create', 'user', u.insertId, role); s.status(201).json({ id: u.insertId });
    } catch (e) { await conn.rollback(); if (e.code === 'ER_DUP_ENTRY') return bad(s, 'That email is already registered.', 409); throw e; } finally { conn.release(); }
  }));
  admin.put('/users/:id', wrap(async (q, s) => {
    const id = +q.params.id, { full_name, email, role, is_active } = q.body || {};
    if (id === q.user.id && (role && role !== 'admin' || is_active === false || is_active === 0 || is_active === '0')) return bad(s, 'You cannot demote or deactivate your own account.');
    if (email !== undefined && !EMAIL.test(email)) return bad(s, 'Invalid email.');
    if (role !== undefined && !['admin', 'teacher', 'student'].includes(role)) return bad(s, 'Invalid role.');
    const o = {}; if (full_name) o.full_name = full_name.trim(); if (email) o.email = email.toLowerCase(); if (is_active !== undefined) o.is_active = +(is_active === true || is_active === 1 || is_active === '1');
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      if (Object.keys(o).length) { const [x] = await conn.query('UPDATE users SET ? WHERE id=?', [o, id]); if (!x.affectedRows) { await conn.rollback(); return bad(s, 'User not found.', 404); } }
      if (role) await setRole(conn, id, role);
      if (o.is_active === 0) await conn.query('DELETE FROM sessions WHERE user_id=?', [id]);
      await conn.commit(); log(q, 'user.update', 'user', id); s.json({ ok: true });
    } catch (e) { await conn.rollback(); if (e.code === 'ER_DUP_ENTRY') return bad(s, 'That email is already in use.', 409); throw e; } finally { conn.release(); }
  }));
  admin.delete('/users/:id', wrap(async (q, s) => {
    if (+q.params.id === q.user.id) return bad(s, 'You cannot delete your own account.');
    const [x] = await pool.query('DELETE FROM users WHERE id=?', [q.params.id]); // uploads stay, uploaded_by -> NULL
    if (!x.affectedRows) return bad(s, 'User not found.', 404); log(q, 'user.delete', 'user', +q.params.id); s.json({ ok: true });
  }));

  /* ----- feedback ----- */
  admin.get('/feedback', wrap(async (q, s) => {
    const page = Math.max(1, +q.query.page || 1), limit = 20, where = ['1=1'], a = [];
    if (q.query.q) { where.push('(name LIKE ? OR email LIKE ? OR subject LIKE ? OR message LIKE ?)'); a.push(...Array(4).fill(`%${q.query.q}%`)); }
    if (q.query.state === 'unread') where.push('is_read=0'); if (q.query.state === 'unresolved') where.push('is_resolved=0');
    const [rows] = await pool.query(`SELECT * FROM feedback WHERE ${where.join(' AND ')} ORDER BY created_at DESC LIMIT ? OFFSET ?`, [...a, limit, (page - 1) * limit]);
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) total FROM feedback WHERE ${where.join(' AND ')}`, a);
    s.json({ data: rows, page, limit, total });
  }));
  admin.patch('/feedback/:id', wrap(async (q, s) => {
    const o = {}; for (const k of ['is_read', 'is_resolved']) if (q.body?.[k] !== undefined) o[k] = q.body[k] ? 1 : 0;
    if (!Object.keys(o).length) return bad(s, 'Nothing to update.');
    const [x] = await pool.query('UPDATE feedback SET ? WHERE id=?', [o, q.params.id]); if (!x.affectedRows) return bad(s, 'Not found.', 404); s.json({ ok: true });
  }));
  admin.delete('/feedback/:id', wrap(async (q, s) => { await pool.query('DELETE FROM feedback WHERE id=?', [q.params.id]); log(q, 'feedback.delete', 'feedback', +q.params.id); s.json({ ok: true }); }));

  /* ----- website content, settings, profile ----- */
  admin.get('/content', wrap(async (_q, s) => s.json({ content: Object.fromEntries((await pool.query('SELECT * FROM website_content'))[0].map(r => [r.content_key, r])), settings: await getSettings() })));
  admin.put('/content/:key', wrap(async (q, s) => {
    if (!['about', 'mission', 'vision'].includes(q.params.key)) return bad(s, 'Unknown content key.');
    await pool.query('INSERT INTO website_content(content_key,title,body) VALUES (?,?,?) ON DUPLICATE KEY UPDATE title=VALUES(title),body=VALUES(body)', [q.params.key, q.body?.title || null, String(q.body?.body ?? '').slice(0, 10000)]);
    log(q, 'content.update', 'content', null, q.params.key); s.json({ ok: true });
  }));
  admin.get('/settings', wrap(async (_q, s) => s.json(await getSettings())));
  admin.put('/settings', wrap(async (q, s) => {
    for (const k of SETTING_KEYS) if (q.body?.[k] !== undefined)
      await pool.query('INSERT INTO site_settings(setting_key,setting_value) VALUES (?,?) ON DUPLICATE KEY UPDATE setting_value=VALUES(setting_value)', [k, String(q.body[k]).slice(0, 1000)]);
    log(q, 'settings.update', 'settings'); s.json({ ok: true });
  }));
  admin.put('/profile', wrap(async (q, s) => {
    const { full_name, email } = q.body || {}; if (!full_name || !EMAIL.test(email || '')) return bad(s, 'Enter a name and a valid email.');
    try { await pool.query('UPDATE users SET full_name=?,email=? WHERE id=?', [full_name.trim(), email.toLowerCase(), q.user.id]); s.json({ ok: true }); }
    catch (e) { if (e.code === 'ER_DUP_ENTRY') return bad(s, 'That email is already in use.', 409); throw e; }
  }));
  admin.post('/password', wrap(async (q, s) => {
    const { current, next } = q.body || {};
    if (!next || next.length < 10) return bad(s, 'New password must be at least 10 characters.');
    const [[u]] = await pool.query('SELECT password_hash FROM users WHERE id=?', [q.user.id]);
    if (!(await bcrypt.compare(current || '', u.password_hash))) return bad(s, 'Current password is incorrect.', 403);
    await pool.query('UPDATE users SET password_hash=? WHERE id=?', [await bcrypt.hash(next, 12), q.user.id]);
    await pool.query('DELETE FROM sessions WHERE user_id=? AND id<>?', [q.user.id, q.sessionKey]); // sign out other devices log(q, 'password.change', 'user', q.user.id); s.json({ ok: true });
  }));

  /* ----- reports (+CSV) ----- */
  admin.get('/reports', wrap(async (q, s) => {
    const from = /^\d{4}-\d{2}-\d{2}$/.test(q.query.from || '') ? q.query.from : '1970-01-01', to = (/^\d{4}-\d{2}-\d{2}$/.test(q.query.to || '') ? q.query.to : '2999-12-31') + ' 23:59:59';
    const where = ['1=1'], a = [];
    for (const [k, col] of [['level', 'r.level_id'], ['category', 'r.category_id'], ['subject', 'r.subject_id']]) if (q.query[k]) { where.push(`${col}=?`); a.push(+q.query[k] || 0); }
    const [rows] = await pool.query(`SELECT r.id,r.title,c.name category,l.name level,s.name subject,r.class_label class,r.status,
      (SELECT COUNT(*) FROM resource_downloads d WHERE d.resource_id=r.id AND d.created_at BETWEEN ? AND ?) downloads,
      (SELECT COUNT(*) FROM resource_views v WHERE v.resource_id=r.id AND v.created_at BETWEEN ? AND ?) views,
      DATE_FORMAT(r.created_at,'%Y-%m-%d') uploaded FROM resources r JOIN resource_categories c ON c.id=r.category_id
      JOIN education_levels l ON l.id=r.level_id JOIN subjects s ON s.id=r.subject_id WHERE ${where.join(' AND ')} ORDER BY downloads DESC,r.id`, [from, to, from, to, ...a]);
    if (q.query.format === 'csv') {
      const cell = v => { v = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return `"${v.replace(/"/g, '""')}"`; }; // blocks spreadsheet formula injection
      const cols = ['id', 'title', 'category', 'level', 'subject', 'class', 'status', 'downloads', 'views', 'uploaded'];
      s.type('text/csv').attachment('elimuhuru-report.csv').send([cols.join(','), ...rows.map(r => cols.map(c => cell(r[c])).join(','))].join('\r\n'));
      return;
    }
    const [[u]] = await pool.query(`SELECT COUNT(*) users,SUM(r.name='student') students,SUM(r.name='teacher') teachers FROM users x JOIN user_roles ur ON ur.user_id=x.id JOIN roles r ON r.id=ur.role_id WHERE x.created_at BETWEEN ? AND ?`, [from, to]);
    const subj = {}; for (const r of rows) subj[r.subject] = (subj[r.subject] || 0) + r.downloads;
    s.json({ users: { users: u.users, students: +u.students || 0, teachers: +u.teachers || 0 }, totals: { resources: rows.length, downloads: rows.reduce((t, r) => t + r.downloads, 0), views: rows.reduce((t, r) => t + r.views, 0) },
      subjects: Object.entries(subj).sort((x, y) => y[1] - x[1]).slice(0, 10), resources: rows, trends: { users: await series('users'), uploads: await series('resources') } });
  }));

  /* ----- public: content + feedback ----- */
  api.get('/content', wrap(async (_q, s) => {
    s.set('Cache-Control', 'public, max-age=30');
    const content = Object.fromEntries((await pool.query('SELECT content_key k,title,body FROM website_content'))[0].map(r => [r.k, r]));
    const [faqs] = await pool.query('SELECT question,answer FROM faqs WHERE is_published=1 ORDER BY sort_order,id');
    const [announcements] = await pool.query('SELECT title,body,is_notice FROM announcements WHERE is_published=1 AND (starts_at IS NULL OR starts_at<=NOW()) AND (ends_at IS NULL OR ends_at>=NOW()) ORDER BY id DESC LIMIT 5');
    const st = await getSettings();
    s.json({ content, faqs, announcements, contact: { email: st.contact_email, phone: st.contact_phone, address: st.contact_address }, site: { name: st.site_name, description: st.site_description } });
  }));
  api.post('/feedback', rateLimit({ windowMs: 60 * 60e3, max: 10, message: { error: 'Too many messages. Please try again later.' } }), wrap(async (q, s) => {
    const { name, email, subject, message } = q.body || {};
    if (!message || message.trim().length < 5 || message.length > 3000) return bad(s, 'Please write a message of 5 to 3000 characters.');
    if (email && !EMAIL.test(email)) return bad(s, 'Enter a valid email or leave it blank.');
    await pool.query('INSERT INTO feedback(user_id,name,email,subject,message) VALUES (?,?,?,?,?)',
      [q.user?.id ?? null, (name || q.user?.full_name || '').slice(0, 120) || null, (email || q.user?.email || '').slice(0, 190) || null, (subject || '').slice(0, 200) || null, message.trim()]);
    s.status(201).json({ ok: true });
  }));
};
