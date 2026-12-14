// End-to-end checks against a RUNNING server (Node 18+, no extra packages).
// Usage:  npm test        (reads ADMIN_EMAIL / ADMIN_PASSWORD from .env; optional BASE=http://localhost:3000)
// It creates its own test resources and user, and deletes them afterwards.
require('dotenv').config();
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || 3000}`;
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS  ' : 'FAIL  ') + m); };

class Client {
  constructor() { this.cookie = ''; }
  async req(path, opt = {}) {
    const headers = { ...(opt.headers || {}) };
    if (this.cookie) headers.cookie = this.cookie;
    if (opt.json) { headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(opt.json); }
    const r = await fetch(BASE + path, { method: opt.method || 'GET', headers, body: opt.body, redirect: 'manual' });
    for (const sc of (r.headers.getSetCookie?.() || [])) {
      const kv = sc.split(';')[0];
      this.cookie = /^[^=]+=$/.test(kv) ? '' : kv;
    }
    return r;
  }
  async json(path, opt) { const r = await this.req(path, opt); let j = null; try { j = await r.clone().json(); } catch (_) {} return { status: r.status, body: j, res: r }; }
}
const pdfBlob = txt => new Blob([`%PDF-1.4\n${txt}\n%%EOF`], { type: 'application/pdf' });
const form = (o, file) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.append(k, v); if (file) f.append('file', file.blob, file.name); return f; };

(async () => {
  const visitor = new Client(), admin = new Client(), student = new Client();
  const stamp = Date.now(), email = `smoke+${stamp}@example.com`, made = [];

  // --- visitor can browse ---
  let r = await visitor.json('/api/resources'); ok(r.status === 200 && Array.isArray(r.body.data), 'visitor can browse the resource list');
  r = await visitor.json('/api/filters'); ok(r.status === 200 && r.body.levels.length > 0, 'visitor can load filters (run `npm run seed` if this fails)');
  const filters = r.body;
  r = await visitor.req('/'); ok(r.status === 200, 'public homepage loads');

  // --- admin login + create resources ---
  r = await admin.json('/api/auth/login', { method: 'POST', json: { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD } });
  ok(r.status === 200 && r.body.user.roles.includes('admin'), 'admin can log in (needs ADMIN_EMAIL / ADMIN_PASSWORD in .env)');
  if (r.status !== 200) { console.log('\nCannot continue without admin login.'); process.exit(1); }
  const level = filters.levels.find(l => filters.subjects.some(s => s.level_id === l.id)), subject = filters.subjects.find(s => s.level_id === level.id);
  const base = { category_id: filters.categories[0].id, level_id: level.id, subject_id: subject.id, class_label: 'Test class' };
  r = await admin.json('/api/admin/resources', { method: 'POST', body: form({ ...base, title: `SMOKE published ${stamp}`, status: 'published' }, { blob: pdfBlob('published'), name: 'a.pdf' }) });
  ok(r.status === 201, 'admin can upload and publish a resource'); const pub = r.body?.id; made.push(pub);
  r = await admin.json('/api/admin/resources', { method: 'POST', body: form({ ...base, title: `SMOKE draft ${stamp}`, status: 'draft' }, { blob: pdfBlob('draft'), name: 'b.pdf' }) });
  ok(r.status === 201, 'admin can save a draft'); const draft = r.body?.id; made.push(draft);
  r = await admin.json('/api/admin/resources', { method: 'POST', body: form({ ...base, title: 'bad type' }, { blob: new Blob(['MZ evil']), name: 'x.exe' }) });
  ok(r.status === 400, 'upload of a disallowed file type (.exe) is rejected');
  r = await admin.json('/api/admin/resources', { method: 'POST', body: form({ ...base, title: 'fake pdf' }, { blob: new Blob(['not really a pdf']), name: 'x.pdf' }) });
  ok(r.status === 400, 'upload of a fake .pdf (wrong file contents) is rejected');
  r = await admin.json('/api/admin/resources/' + pub, { method: 'PUT', body: form({ title: `SMOKE published edited ${stamp}` }) });
  ok(r.status === 200, 'admin can edit a resource');

  // --- visitor restrictions ---
  r = await visitor.json('/api/resources?q=' + stamp); ok(r.body.data.some(x => x.id === pub) && !r.body.data.some(x => x.id === draft), 'visitor sees the published resource but not the draft');
  r = await visitor.json('/api/resources/' + pub); ok(r.status === 200 && r.body.title.includes('edited'), 'visitor can view public details; edits show immediately');
  r = await visitor.json('/api/resources/' + draft); ok(r.status === 404, 'visitor cannot view a draft');
  r = await visitor.json(`/api/resources/${pub}/download`); ok(r.status === 401 && r.body.code === 'AUTH_REQUIRED', 'visitor cannot download (401 AUTH_REQUIRED)');
  r = await visitor.json(`/api/resources/${draft}/download`); ok(r.status === 401, 'visitor cannot download a draft either');
  for (const p of ['/uploads/files/x.pdf', '/uploads/', '/uploads', '/.env', '/server.js', '/package.json', '/src/routes.js', '/db/schema.sql'])
    { r = await visitor.req(p); ok(r.status === 404, `direct URL ${p} is not served (got ${r.status})`); }
  r = await visitor.json('/api/admin/resources'); ok(r.status === 401, 'visitor cannot use admin API');

  // --- student: register, download rules, no admin ---
  r = await student.json('/api/auth/register', { method: 'POST', json: { full_name: 'Smoke Student', email, password: 'smoke-test-pass-1', role: 'student' } });
  ok(r.status === 201, 'student can register');
  r = await student.json('/api/auth/register', { method: 'POST', json: { full_name: 'Evil', email: `evil${stamp}@example.com`, password: 'smoke-test-pass-1', role: 'admin' } });
  ok(r.status === 400, 'cannot self-register as admin');
  r = await student.json('/api/admin/resources'); ok(r.status === 403, 'student gets 403 on admin API');
  r = await student.json('/api/admin/users', { method: 'POST', json: { full_name: 'x', email: 'x@example.com', password: 'longpassword1', role: 'admin' } }); ok(r.status === 403, 'student cannot create an admin');
  const dl = await student.req(`/api/resources/${pub}/download`); const txt = await dl.text();
  ok(dl.status === 200 && txt.startsWith('%PDF'), 'signed-in student can download a published resource');
  r = await student.json(`/api/resources/${draft}/download`); ok(r.status === 404, 'signed-in student cannot download an unpublished resource');
  r = await admin.json('/api/admin/resources/' + pub); ok(r.body.download_count >= 1, 'download was recorded');

  // --- logout really ends the session ---
  const oldCookie = student.cookie;
  await student.json('/api/auth/logout', { method: 'POST' });
  r = await student.json(`/api/resources/${pub}/download`); ok(r.status === 401, 'after logout, download is blocked again');
  const replay = new Client(); replay.cookie = oldCookie;
  r = await replay.json(`/api/resources/${pub}/download`); ok(r.status === 401, 'a copied pre-logout cookie no longer works');

  // --- unpublish removes from public ---
  await admin.json(`/api/admin/resources/${pub}/status`, { method: 'PATCH', json: { status: 'draft' } });
  r = await visitor.json('/api/resources/' + pub); ok(r.status === 404, 'unpublished resource disappears from the public site');

  // --- cleanup ---
  for (const id of made.filter(Boolean)) await admin.json('/api/admin/resources/' + id, { method: 'DELETE' });
  r = await admin.json('/api/admin/users?q=' + encodeURIComponent(email)); const u = r.body?.data?.[0];
  if (u) await admin.json('/api/admin/users/' + u.id, { method: 'DELETE' });

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('Test run crashed:', e.message, '\nIs the server running at', BASE, '?'); process.exit(1); });
