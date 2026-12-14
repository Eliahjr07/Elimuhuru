require('dotenv').config();
const express = require('express'), compression = require('compression'), helmet = require('helmet'), cookieParser = require('cookie-parser'), path = require('path');
const { attachUser } = require('./src/auth');
const api = require('./src/routes');

const app = express();
// Only trust X-Forwarded-For when explicitly behind a proxy; otherwise clients could spoof IPs and dodge rate limits.
if (process.env.TRUST_PROXY) app.set('trust proxy', /^\d+$/.test(process.env.TRUST_PROXY) ? +process.env.TRUST_PROXY : process.env.TRUST_PROXY);
app.use(compression());
app.use(helmet({ contentSecurityPolicy: { directives: {
  defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
  fontSrc: ['https://fonts.gstatic.com'], imgSrc: ["'self'", 'data:'], objectSrc: ["'none'"], upgradeInsecureRequests: process.env.NODE_ENV === 'production' ? [] : null } } }));
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());
app.use('/api', (_q, r, n) => { r.set('Cache-Control', 'no-store'); n(); }); // never cache session-dependent responses
app.use('/api', attachUser); // sessions are only looked up for API calls, not for every CSS/JS file

// Reject cross-site state-changing requests (defence in depth on top of SameSite=strict cookies).
app.use('/api', (req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const o = req.get('origin');
  if (o && new URL(o).host !== req.get('host')) return res.status(403).json({ error: 'Cross-origin request blocked.' });
  next();
});
app.use('/api', api);
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }));
app.get('/admin', (_q, r) => r.sendFile(path.join(__dirname, 'public', 'admin.html')));
app.use(express.static(path.join(__dirname, 'public'), { maxAge: '10m', setHeaders: (res, f) => { if (f.endsWith('.html')) res.set('Cache-Control', 'no-cache'); } }));

app.use((err, _req, res, _next) => {
  if (err.code === 'ER_NO_REFERENCED_ROW_2') return res.status(400).json({ error: 'Chosen category, level or subject does not exist.' });
  if (err.code === 'ER_ROW_IS_REFERENCED_2') return res.status(409).json({ error: 'This item is in use by other records and cannot be deleted.' });
  if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'That value already exists.' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON.' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server.' });
});
setInterval(() => require('./src/db').query('DELETE FROM sessions WHERE expires_at<NOW()').catch(() => {}), 3600e3).unref();
app.listen(process.env.PORT || 3000, () => console.log(`ELIMUHURU running on port ${process.env.PORT || 3000}`));
