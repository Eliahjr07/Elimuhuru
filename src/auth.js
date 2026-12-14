const crypto = require('crypto'), pool = require('./db');

const COOKIE = 'elimu_sid', TTL = 8 * 3600e3;
// Only a hash of the session id is stored, so a database leak does not expose usable cookies.
const hash = id => crypto.createHash('sha256').update(id).digest('hex');

async function destroy(req, res) {
  const sid = req.cookies && req.cookies[COOKIE];
  if (sid) await pool.query('DELETE FROM sessions WHERE id=?', [hash(sid)]);
  res.clearCookie(COOKIE, { path: '/' });
}

// Always creates a brand-new session id (prevents session fixation) and drops any session the browser already had.
async function issue(req, res, userId) {
  await destroy(req, res);
  const sid = crypto.randomBytes(32).toString('hex');
  await pool.query('DELETE FROM sessions WHERE user_id=? AND expires_at<NOW()', [userId]);
  await pool.query('INSERT INTO sessions(id,user_id,expires_at,ip,user_agent) VALUES (?,?,?,?,?)',
    [hash(sid), userId, new Date(Date.now() + TTL), req.ip, (req.get('user-agent') || '').slice(0, 255)]);
  // `secure` follows the actual connection, so plain-http setups still keep you logged in.
  res.cookie(COOKIE, sid, { httpOnly: true, sameSite: 'strict', secure: req.secure, maxAge: TTL, path: '/' });
}

// Looks the session up in the DB on every request: logout, deactivation, deletion and role changes apply immediately.
async function attachUser(req, res, next) {
  try {
    const sid = req.cookies && req.cookies[COOKIE];
    if (sid) {
      const [rows] = await pool.query(
        `SELECT u.id,u.full_name,u.email,GROUP_CONCAT(r.name) roles FROM sessions s
         JOIN users u ON u.id=s.user_id LEFT JOIN user_roles ur ON ur.user_id=u.id LEFT JOIN roles r ON r.id=ur.role_id
         WHERE s.id=? AND s.expires_at>NOW() AND u.is_active=1 GROUP BY s.id,u.id`, [hash(sid)]);
      if (rows[0]) { req.user = { ...rows[0], roles: (rows[0].roles || '').split(',').filter(Boolean) }; req.sessionKey = hash(sid); }
      else res.clearCookie(COOKIE, { path: '/' }); // stale or expired cookie
    }
  } catch (e) { console.error('session lookup failed', e.message); }
  next();
}
const requireLogin = (req, res, next) => req.user ? next() : res.status(401).json({ error: 'Please log in.' });
const requireAdmin = (req, res, next) =>
  !req.user ? res.status(401).json({ error: 'Please log in.' })
  : req.user.roles.includes('admin') ? next() : res.status(403).json({ error: 'Administrator access required.' });

const log = (req, action, entity, entityId, details) =>
  pool.query('INSERT INTO admin_activity_logs(admin_id,action,entity,entity_id,details,ip) VALUES (?,?,?,?,?,?)',
    [req.user?.id ?? null, action, entity, entityId ?? null, details ? String(details).slice(0, 500) : null, req.ip]).catch(() => {});

module.exports = { issue, destroy, attachUser, requireLogin, requireAdmin, log };
