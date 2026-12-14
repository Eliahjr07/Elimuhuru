const multer = require('multer'), path = require('path'), crypto = require('crypto'), fs = require('fs');
const ROOT = path.join(__dirname, '..', 'uploads');
const MAX = (parseInt(process.env.MAX_UPLOAD_MB, 10) || 50) * 1024 * 1024;
const RULES = {
  file: { dir: 'files', ext: ['.pdf', '.doc', '.docx', '.ppt', '.pptx', '.mp4', '.webm', '.mov'] },
  thumbnail: { dir: 'thumbs', ext: ['.jpg', '.jpeg', '.png', '.webp'] }
};
const upload = multer({
  limits: { fileSize: MAX, files: 2 },
  storage: multer.diskStorage({
    destination: (_q, f, cb) => cb(null, path.join(ROOT, RULES[f.fieldname]?.dir || 'files')),
    filename: (_q, f, cb) => cb(null, crypto.randomBytes(16).toString('hex') + path.extname(f.originalname).toLowerCase())
  }),
  fileFilter: (_q, f, cb) => {
    const rule = RULES[f.fieldname];
    if (!rule) return cb(new Error('Unexpected upload field.'));
    if (!rule.ext.includes(path.extname(f.originalname).toLowerCase()))
      return cb(new Error(`${f.fieldname === 'file' ? 'File' : 'Thumbnail'} type not allowed. Allowed: ${rule.ext.join(', ')}`));
    cb(null, true);
  }
}).fields([{ name: 'file', maxCount: 1 }, { name: 'thumbnail', maxCount: 1 }]);

const remove = (rel) => rel && fs.unlink(path.join(ROOT, rel), () => {});
const rel = (f) => f ? path.join(RULES[f.fieldname].dir, f.filename) : null;

// Extension alone is spoofable, so also check the file's leading bytes ("magic numbers").
const OLE = [[0, 'd0cf11e0']], ZIP = [[0, '504b0304']], FTYP = [[4, '66747970']];
const SIG = { '.pdf': [[0, '25504446']], '.docx': ZIP, '.pptx': ZIP, '.doc': OLE, '.ppt': OLE, '.mp4': FTYP, '.mov': FTYP, '.webm': [[0, '1a45dfa3']],
  '.jpg': [[0, 'ffd8ff']], '.jpeg': [[0, 'ffd8ff']], '.png': [[0, '89504e47']], '.webp': [[0, '52494646'], [8, '57454250']] };
async function verify(files) {
  for (const f of Object.values(files || {}).flat()) {
    const ext = path.extname(f.originalname).toLowerCase(), fh = await fs.promises.open(f.path, 'r'), buf = Buffer.alloc(12);
    try { await fh.read(buf, 0, 12, 0); } finally { await fh.close(); }
    if (!(SIG[ext] || []).every(([o, h]) => buf.subarray(o, o + h.length / 2).toString('hex') === h))
      return `"${f.originalname}" does not look like a valid ${ext} file.`;
  }
  return null;
}
module.exports = { upload, remove, rel, verify, ROOT, MAX };
