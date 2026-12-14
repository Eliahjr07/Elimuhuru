// Seeds only what the system needs to start: roles, levels, categories, subjects, defaults, first admin.
require('dotenv').config();
const bcrypt = require('bcryptjs'), pool = require('../src/db');
(async () => {
  const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD || ADMIN_PASSWORD.length < 10) throw new Error('Set ADMIN_EMAIL and an ADMIN_PASSWORD of 10+ characters in .env');

  for (const r of ['admin', 'teacher', 'student']) await pool.query('INSERT IGNORE INTO roles(name) VALUES (?)', [r]);

  const levels = [
    ['primary', 'Primary Education', 'Build a strong foundation', 'Standard 1 – 7', 1],
    ['secondary', 'Ordinary Secondary Education (O-Level)', 'Explore. Understand. Achieve.', 'Form 1 – 4', 2],
    ['advanced', 'Advanced Secondary Education (A-Level)', 'Take your learning further', 'Form 5 – 6', 3]
  ];
  for (const l of levels) await pool.query('INSERT IGNORE INTO education_levels(slug,name,tagline,class_range,sort_order) VALUES (?,?,?,?,?)', l);

  const cats = [['lesson-notes', 'Lesson Notes'], ['scheme-of-work', 'Scheme of Work'], ['lesson-plans', 'Lesson Plans'], ['practical-guides', 'Practical Guides'],
    ['past-papers', 'Past Papers'], ['marking-schemes', 'Marking Schemes'], ['textbooks', 'Textbooks'], ['study-guides', 'Study Guides'],
    ['educational-videos', 'Educational Videos'], ['other', 'Other Learning Materials']];
  for (const [i, c] of cats.entries()) await pool.query('INSERT IGNORE INTO resource_categories(slug,name,sort_order) VALUES (?,?,?)', [c[0], c[1], i]);

  const subj = { primary: ['Kiswahili', 'English', 'Mathematics', 'Science'], secondary: ['Biology', 'Chemistry', 'Physics', 'Mathematics', 'English', 'Kiswahili', 'Geography', 'History'], advanced: ['Physics', 'Chemistry', 'Biology', 'Advanced Mathematics', 'General Studies'] };
  for (const [slug, names] of Object.entries(subj)) {
    const [[lv]] = await pool.query('SELECT id FROM education_levels WHERE slug=?', [slug]);
    for (const n of names) await pool.query('INSERT IGNORE INTO subjects(name,level_id) VALUES (?,?)', [n, lv.id]);
  }

  const settings = { site_name: 'ELIMUHURU', site_description: 'Learn. Teach. Grow.', maintenance_mode: '0' };
  for (const [k, v] of Object.entries(settings)) await pool.query('INSERT IGNORE INTO site_settings(setting_key,setting_value) VALUES (?,?)', [k, v]);

  const def = { about: ['Knowledge for everyone', 'ELIMUHURU gathers lesson notes, schemes of work, lesson plans, practical guides, past papers and marking schemes in one library, so teachers spend less time searching and more time teaching.'],
    mission: ['Mission', 'Empowering people through education, technology, and opportunities.'], vision: ['Vision', 'A skilled, informed, innovative, and empowered society.'] };
  for (const [k, v] of Object.entries(def)) await pool.query('INSERT IGNORE INTO website_content(content_key,title,body) VALUES (?,?,?)', [k, v[0], v[1]]);
  const [[{ n }]] = await pool.query('SELECT COUNT(*) n FROM faqs');
  if (!n) for (const [i, f] of [['How do I find a resource for my class?', 'Use the search box or the education-level filter on any resource page.'],
    ['Can I save resources for later?', 'Yes. Select the bookmark icon on a card. Saved items stay on this device.'],
    ['How do I upload my own resources?', 'Resources are published by the ELIMUHURU administrators. Send us feedback if you would like to contribute.']].entries())
    await pool.query('INSERT INTO faqs(question,answer,sort_order) VALUES (?,?,?)', [f[0], f[1], i]);

  const [ex] = await pool.query('SELECT id FROM users WHERE email=?', [ADMIN_EMAIL.toLowerCase()]);
  if (ex.length) console.log('Admin already exists, skipped.');
  else {
    const hash = await bcrypt.hash(ADMIN_PASSWORD, 12);
    const [u] = await pool.query('INSERT INTO users(full_name,email,password_hash) VALUES (?,?,?)', [ADMIN_NAME || 'Administrator', ADMIN_EMAIL.toLowerCase(), hash]);
    await pool.query('INSERT INTO user_roles(user_id,role_id) SELECT ?, id FROM roles WHERE name="admin"', [u.insertId]);
    console.log('Admin created:', ADMIN_EMAIL);
  }
  await pool.end();
})().catch(e => { console.error(e.message); process.exit(1); });
