// Creates the database (if missing) and all tables. Safe to re-run.
require('dotenv').config();
const fs = require('fs'), path = require('path'), mysql = require('mysql2/promise');
(async () => {
  const { DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME } = process.env;
  const c = await mysql.createConnection({ host: DB_HOST, port: DB_PORT, user: DB_USER, password: DB_PASSWORD, multipleStatements: true });
  await c.query(`CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await c.query(`USE \`${DB_NAME}\``);
  await c.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
  // Safe index migrations: only added if missing, never touches data.
  const ensure = async (t, n, cols) => {
    const [r] = await c.query('SELECT 1 FROM information_schema.statistics WHERE table_schema=? AND table_name=? AND index_name=? LIMIT 1', [DB_NAME, t, n]);
    if (!r.length) { await c.query(`ALTER TABLE \`${t}\` ADD INDEX \`${n}\` (${cols})`); console.log('Added index', n); }
  };
  await ensure('resources', 'idx_res_pub_date', 'status, published_at, id');
  await ensure('resources', 'idx_res_featured', 'status, featured, published_at');
  await ensure('resource_downloads', 'idx_dl_user', 'user_id');
  await ensure('resource_downloads', 'idx_dl_created', 'created_at');
  await ensure('resource_views', 'idx_vw_created', 'created_at');
  await c.end();
  console.log('Migration complete.');
})().catch(e => { console.error(e.message); process.exit(1); });
