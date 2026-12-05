import express from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3001);
const STORAGE_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(__dirname, 'storage');
const UPLOADS_DIR = path.join(STORAGE_DIR, 'uploads');
const PORTFOLIO_FILE = path.join(STORAGE_DIR, 'portfolio.json');
const ADMIN_FILE = path.join(STORAGE_DIR, 'admin.json');
const DIST_DIR = path.join(__dirname, 'dist');

const DEFAULT_PASSWORD = process.env.ADMIN_PASSWORD || 'yousef2026';

const DEFAULT_PROFILE = {
  name: 'Yousef Rashed',
  role: 'Colorist',
  location: 'Egypt',
  phone: '01060075900',
  email: 'yousefrashed1980@gmail.com',
  intro: 'Yousef Rashed — Colorist working across Egypt and remote productions.',
  bio1: 'Color grading is about shaping light, contrast, and emotion in service of the story. Working from Egypt, I collaborate with directors, cinematographers, and production houses across films, commercials, music videos, and visual projects.',
  bio2: 'Every project is approached with discipline for tone, balance, and visual continuity — crafted to hold its atmosphere across cinema and screen.',
  portraitFile: '',
  portraitUrl: '/yousef-rashed.jpg',
};

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

function hashPass(plain) {
  return crypto
    .createHash('sha256')
    .update(`yr_salt_2026:${plain}`)
    .digest('hex');
}

function writeJsonAtomic(filePath, data) {
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, filePath);
}

function readAdminConfig() {
  if (fs.existsSync(ADMIN_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(ADMIN_FILE, 'utf8'));
      if (parsed.passwordHash && parsed.secret) return parsed;
    } catch {}
  }
  const initial = {
    passwordHash: hashPass(DEFAULT_PASSWORD),
    secret: crypto.randomBytes(32).toString('hex'),
  };
  writeJsonAtomic(ADMIN_FILE, initial);
  return initial;
}

function readPortfolio() {
  if (fs.existsSync(PORTFOLIO_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(PORTFOLIO_FILE, 'utf8'));
      return {
        works: Array.isArray(parsed.works) ? parsed.works : [],
        profile: { ...DEFAULT_PROFILE, ...(parsed.profile || {}) },
      };
    } catch {}
  }
  const initial = { works: [], profile: { ...DEFAULT_PROFILE } };
  writeJsonAtomic(PORTFOLIO_FILE, initial);
  return initial;
}

function savePortfolio(data) {
  writeJsonAtomic(PORTFOLIO_FILE, data);
}

function removeUploadedFile(filename) {
  if (!filename) return;
  const safeName = path.basename(filename);
  const full = path.join(UPLOADS_DIR, safeName);
  try {
    if (fs.existsSync(full)) fs.unlinkSync(full);
  } catch {}
}

function hydrateWork(item) {
  const src = item.mediaFile ? `/uploads/${encodeURIComponent(item.mediaFile)}` : item.remoteUrl || '';
  const poster = item.posterFile
    ? `/uploads/${encodeURIComponent(item.posterFile)}`
    : item.remotePosterUrl || (item.mediaType === 'image' ? src : '');
  return { ...item, src, poster };
}

function hydrateProfile(profile) {
  const portraitUrl = profile.portraitFile
    ? `/uploads/${encodeURIComponent(profile.portraitFile)}`
    : profile.portraitRemoved
    ? ''
    : profile.portraitUrl || DEFAULT_PROFILE.portraitUrl;
  return { ...DEFAULT_PROFILE, ...profile, portraitUrl };
}

/* Signed HMAC token helpers */
function signToken(secret) {
  const exp = Date.now() + 7 * 24 * 60 * 60 * 1000;
  const payload = String(exp);
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

function verifyToken(token, secret) {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const exp = Number(payload);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  try {
    const a = Buffer.from(sig, 'hex');
    const b = Buffer.from(expected, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

function requireAdmin(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const cfg = readAdminConfig();
  if (!verifyToken(token, cfg.secret)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  return next();
}

/* Streaming disk storage — supports ANY image/video file size */
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase().replace(/[^a-z0-9.]/g, '') || '.bin';
    const unique = `${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`;
    cb(null, unique);
  },
});

const upload = multer({
  storage,
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/') || file.mimetype.startsWith('video/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image and video files are allowed.'));
    }
  },
});

const app = express();
app.use(express.json({ limit: '2mb' }));

/* Serve uploaded media with byte-range support for video seeking */
app.use(
  '/uploads',
  express.static(UPLOADS_DIR, {
    maxAge: '365d',
    immutable: true,
    acceptRanges: true,
  })
);

/* ── PUBLIC PORTFOLIO READ ── */
app.get('/api/portfolio', (_req, res) => {
  const data = readPortfolio();
  const sorted = [...data.works].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    works: sorted.map(hydrateWork),
    profile: hydrateProfile(data.profile),
    uploadMode: 'local',
    storageReady: true,
  });
});

/* ── ADMIN AUTH ── */
app.post('/api/admin/login', (req, res) => {
  const password = String(req.body?.password || '');
  const cfg = readAdminConfig();
  const candidate = hashPass(password);
  try {
    const a = Buffer.from(candidate, 'hex');
    const b = Buffer.from(cfg.passwordHash, 'hex');
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return res.json({ token: signToken(cfg.secret) });
    }
  } catch {}
  return res.status(401).json({ error: 'Incorrect password.' });
});

app.get('/api/admin/session', requireAdmin, (_req, res) => {
  res.json({ ok: true });
});

app.put('/api/admin/password', requireAdmin, (req, res) => {
  const currentPassword = String(req.body?.currentPassword || '');
  const newPassword = String(req.body?.newPassword || '');
  if (newPassword.length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters.' });
  }
  const cfg = readAdminConfig();
  if (hashPass(currentPassword) !== cfg.passwordHash) {
    return res.status(400).json({ error: 'Current password is incorrect.' });
  }
  const nextCfg = {
    passwordHash: hashPass(newPassword),
    secret: crypto.randomBytes(32).toString('hex'),
  };
  writeJsonAtomic(ADMIN_FILE, nextCfg);
  return res.json({ ok: true, token: signToken(nextCfg.secret) });
});

/* ── ADMIN WORKS CRUD ── */
const workUploadFields = upload.fields([
  { name: 'file', maxCount: 1 },
  { name: 'poster', maxCount: 1 },
]);

app.post('/api/admin/works', requireAdmin, workUploadFields, (req, res) => {
  const data = readPortfolio();
  const mainFile = req.files?.file?.[0] || null;
  const posterFile = req.files?.poster?.[0] || null;

  const title = String(req.body?.title || '').trim();
  const remoteUrl = String(req.body?.remoteUrl || '').trim();
  const remotePosterUrl = String(req.body?.remotePosterUrl || '').trim();

  if (!title) {
    if (mainFile) removeUploadedFile(mainFile.filename);
    if (posterFile) removeUploadedFile(posterFile.filename);
    return res.status(400).json({ error: 'Title is required.' });
  }
  if (!mainFile && !remoteUrl) {
    if (posterFile) removeUploadedFile(posterFile.filename);
    return res.status(400).json({ error: 'An image/video file or direct URL is required.' });
  }

  let mediaType = req.body?.mediaType === 'video' ? 'video' : 'image';
  if (mainFile) {
    mediaType = mainFile.mimetype.startsWith('video/') ? 'video' : 'image';
  }

  const item = {
    id: `work_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    title,
    place: String(req.body?.place || '').trim(),
    category: String(req.body?.category || 'Cinema & Docs').trim(),
    year: String(req.body?.year || new Date().getFullYear()).trim(),
    note: String(req.body?.note || '').trim(),
    featured: req.body?.featured === 'true' || req.body?.featured === true,
    mediaType,
    mediaFile: mainFile ? mainFile.filename : '',
    posterFile: posterFile ? posterFile.filename : '',
    remoteUrl: mainFile ? '' : remoteUrl,
    remotePosterUrl: posterFile ? '' : remotePosterUrl,
    order: data.works.length,
    createdAt: Date.now(),
  };

  data.works.push(item);
  savePortfolio(data);
  return res.status(201).json({ work: hydrateWork(item) });
});

const handlePatchWork = (req, res) => {
  const workId = req.params.id || req.query?.id || req.body?.id;
  const data = readPortfolio();
  const idx = data.works.findIndex((w) => w.id === workId);
  if (idx === -1) {
    if (req.files?.file?.[0]) removeUploadedFile(req.files.file[0].filename);
    if (req.files?.poster?.[0]) removeUploadedFile(req.files.poster[0].filename);
    return res.status(404).json({ error: 'Work not found.' });
  }

  const existing = data.works[idx];
  const mainFile = req.files?.file?.[0] || null;
  const posterFile = req.files?.poster?.[0] || null;

  let mediaFile = existing.mediaFile || '';
  let posterFileName = existing.posterFile || '';
  let mediaType = existing.mediaType || 'image';
  let remoteUrl = existing.remoteUrl || '';
  let remotePosterUrl = existing.remotePosterUrl || '';

  if (req.body?.mediaType === 'video' || req.body?.mediaType === 'image') {
    mediaType = req.body.mediaType;
  }

  if (mainFile) {
    removeUploadedFile(mediaFile);
    mediaFile = mainFile.filename;
    mediaType = mainFile.mimetype.startsWith('video/') ? 'video' : 'image';
    remoteUrl = '';
  } else if (typeof req.body?.remoteUrl === 'string' && req.body.remoteUrl.trim()) {
    removeUploadedFile(mediaFile);
    mediaFile = '';
    remoteUrl = req.body.remoteUrl.trim();
  }

  if (posterFile) {
    removeUploadedFile(posterFileName);
    posterFileName = posterFile.filename;
    remotePosterUrl = '';
  } else if (typeof req.body?.remotePosterUrl === 'string') {
    if (req.body.remotePosterUrl.trim()) {
      removeUploadedFile(posterFileName);
      posterFileName = '';
      remotePosterUrl = req.body.remotePosterUrl.trim();
    }
  }

  const featuredVal =
    req.body?.featured !== undefined
      ? req.body.featured === 'true' || req.body.featured === true
      : existing.featured;

  const updated = {
    ...existing,
    title: req.body?.title !== undefined ? String(req.body.title).trim() : existing.title,
    place: req.body?.place !== undefined ? String(req.body.place).trim() : existing.place,
    category: req.body?.category !== undefined ? String(req.body.category).trim() : existing.category,
    year: req.body?.year !== undefined ? String(req.body.year).trim() : existing.year,
    note: req.body?.note !== undefined ? String(req.body.note).trim() : existing.note,
    featured: featuredVal,
    mediaType,
    mediaFile,
    posterFile: posterFileName,
    remoteUrl,
    remotePosterUrl,
  };

  data.works[idx] = updated;
  savePortfolio(data);
  return res.json({ work: hydrateWork(updated) });
};

app.patch('/api/admin/works/:id', requireAdmin, workUploadFields, handlePatchWork);
app.patch('/api/admin/works', requireAdmin, workUploadFields, handlePatchWork);

const handleDeleteWork = (req, res) => {
  const workId = req.params.id || req.query?.id;
  const data = readPortfolio();
  const idx = data.works.findIndex((w) => w.id === workId);
  if (idx === -1) return res.status(404).json({ error: 'Work not found.' });

  const [removed] = data.works.splice(idx, 1);
  removeUploadedFile(removed.mediaFile);
  removeUploadedFile(removed.posterFile);
  data.works.forEach((w, i) => {
    w.order = i;
  });
  savePortfolio(data);
  return res.json({ ok: true });
};

app.delete('/api/admin/works/:id', requireAdmin, handleDeleteWork);
app.delete('/api/admin/works', requireAdmin, handleDeleteWork);

app.post('/api/admin/reorder', requireAdmin, (req, res) => {
  const orderedIds = Array.isArray(req.body?.orderedIds) ? req.body.orderedIds : [];
  const data = readPortfolio();
  const map = new Map(data.works.map((w) => [w.id, w]));
  const next = [];
  orderedIds.forEach((id) => {
    if (map.has(id)) {
      next.push(map.get(id));
      map.delete(id);
    }
  });
  map.forEach((w) => next.push(w));
  next.forEach((w, i) => {
    w.order = i;
  });
  data.works = next;
  savePortfolio(data);
  return res.json({ ok: true });
});

/* ── ADMIN PROFILE UPDATE ── */
app.put('/api/admin/profile', requireAdmin, upload.single('portrait'), (req, res) => {
  const data = readPortfolio();
  const prev = data.profile || { ...DEFAULT_PROFILE };
  let portraitFile = prev.portraitFile || '';
  let portraitRemoved = Boolean(prev.portraitRemoved);

  if (req.file) {
    removeUploadedFile(portraitFile);
    portraitFile = req.file.filename;
    portraitRemoved = false;
  } else if (req.body?.removePortrait === 'true') {
    removeUploadedFile(portraitFile);
    portraitFile = '';
    portraitRemoved = true;
  }

  data.profile = {
    ...DEFAULT_PROFILE,
    ...prev,
    name: req.body?.name !== undefined ? String(req.body.name).trim() : prev.name,
    role: req.body?.role !== undefined ? String(req.body.role).trim() : prev.role,
    location: req.body?.location !== undefined ? String(req.body.location).trim() : prev.location,
    phone: req.body?.phone !== undefined ? String(req.body.phone).trim() : prev.phone,
    email: req.body?.email !== undefined ? String(req.body.email).trim() : prev.email,
    intro: req.body?.intro !== undefined ? String(req.body.intro).trim() : prev.intro,
    bio1: req.body?.bio1 !== undefined ? String(req.body.bio1).trim() : prev.bio1,
    bio2: req.body?.bio2 !== undefined ? String(req.body.bio2).trim() : prev.bio2,
    portraitFile,
    portraitRemoved,
    portraitUrl: portraitRemoved ? '' : prev.portraitUrl || DEFAULT_PROFILE.portraitUrl,
  };

  savePortfolio(data);
  return res.json({ profile: hydrateProfile(data.profile) });
});

/* Serve built React app in production */
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) {
      return next();
    }
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

/* Error handler */
app.use((err, _req, res, _next) => {
  res.status(400).json({ error: err?.message || 'Request failed.' });
});

app.listen(PORT, () => {
  console.log(`Yousef Rashed portfolio server running on http://localhost:${PORT}`);
  console.log(`Storage directory (zero DB): ${STORAGE_DIR}`);
});
