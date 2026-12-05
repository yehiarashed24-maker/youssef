import { del, list, put } from '@vercel/blob';
import crypto from 'node:crypto';

const PORTFOLIO_BLOB_PATH = 'meta/portfolio.json';
const PASS_BLOB_PATH = 'meta/pass.json';

export const DEFAULT_PROFILE = {
  name: 'Yousef Rashed',
  role: 'Colorist',
  location: 'Egypt',
  phone: '01060075900',
  email: 'yousefrashed1980@gmail.com',
  intro: 'Yousef Rashed — Colorist working across Egypt and remote productions.',
  bio1: 'Color grading is about shaping light, contrast, and emotion in service of the story. Working from Egypt, I collaborate with directors, cinematographers, and production houses across films, commercials, music videos, and visual projects.',
  bio2: 'Every project is approached with discipline for tone, balance, and visual continuity — crafted to hold its atmosphere across cinema and screen.',
  portraitUrl: '/yousef-rashed.jpg',
  portraitRemoved: false,
};

function getSigningSecret() {
  const base =
    process.env.ADMIN_SECRET ||
    process.env.BLOB_READ_WRITE_TOKEN ||
    'yr_fallback_dev_secret_change_me';
  return crypto.createHash('sha256').update(`yr_hmac_2026:${base}`).digest('hex');
}

export function hashPasswordScrypt(plain, saltHex) {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(plain), salt, 64).toString('hex');
  return { salt, hash: derived };
}

export function verifyScrypt(plain, salt, expectedHash) {
  try {
    const { hash } = hashPasswordScrypt(plain, salt);
    const a = Buffer.from(hash, 'hex');
    const b = Buffer.from(expectedHash, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function signToken() {
  const secret = getSigningSecret();
  const exp = Date.now() + 7 * 24 * 60 * 60 * 1000;
  const payload = String(exp);
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

export function verifyToken(token) {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const exp = Number(payload);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;
  const expected = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('hex');
  try {
    const a = Buffer.from(sig, 'hex');
    const b = Buffer.from(expected, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function getBearerToken(req) {
  const h = req.headers?.authorization || req.headers?.Authorization || '';
  if (typeof h === 'string' && h.startsWith('Bearer ')) {
    return h.slice(7).trim();
  }
  return '';
}

export function requireAuth(req, res) {
  const token = getBearerToken(req);
  if (!verifyToken(token)) {
    res.status(401).json({ error: 'Unauthorized' });
    return false;
  }
  return true;
}

export function setCors(res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,PUT,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

export function hasBlobToken() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

async function readBlobJson(pathname) {
  if (!hasBlobToken()) return null;
  const { blobs } = await list({ prefix: pathname, limit: 5 });
  const exact = blobs.find((b) => b.pathname === pathname) || blobs[0];
  if (!exact) return null;
  const stamp = exact.uploadedAt ? new Date(exact.uploadedAt).getTime() : Date.now();
  const res = await fetch(`${exact.url}?v=${stamp}`, { cache: 'no-store' });
  if (!res.ok) return null;
  return res.json();
}

async function writeBlobJson(pathname, data) {
  if (!hasBlobToken()) {
    throw new Error(
      'Vercel Blob is not connected yet. Open Vercel Dashboard → Storage → Create Blob Store and connect it to this project.'
    );
  }
  await put(pathname, JSON.stringify(data, null, 2), {
    access: 'public',
    contentType: 'application/json',
    addRandomSuffix: false,
    allowOverwrite: true,
    cacheControlMaxAge: 0,
  });
}

export function hydrateWork(item) {
  const src = item.mediaUrl || item.remoteUrl || '';
  const poster =
    item.posterUrl || item.remotePosterUrl || (item.mediaType === 'image' ? src : '');
  return { ...item, src, poster };
}

export function hydrateProfile(profile) {
  const merged = { ...DEFAULT_PROFILE, ...(profile || {}) };
  const portraitUrl = merged.portraitRemoved
    ? ''
    : merged.portraitUrl || DEFAULT_PROFILE.portraitUrl;
  return { ...merged, portraitUrl };
}

export async function readPortfolio() {
  try {
    const parsed = await readBlobJson(PORTFOLIO_BLOB_PATH);
    if (parsed && typeof parsed === 'object') {
      return {
        works: Array.isArray(parsed.works) ? parsed.works : [],
        profile: { ...DEFAULT_PROFILE, ...(parsed.profile || {}) },
      };
    }
  } catch {}
  return { works: [], profile: { ...DEFAULT_PROFILE } };
}

export async function writePortfolio(data) {
  await writeBlobJson(PORTFOLIO_BLOB_PATH, data);
}

export async function verifyAdminPassword(candidate) {
  const defaultPass = process.env.ADMIN_PASSWORD || 'yousef2026';
  try {
    const saved = await readBlobJson(PASS_BLOB_PATH);
    if (saved?.salt && saved?.hash) {
      return verifyScrypt(candidate, saved.salt, saved.hash);
    }
  } catch {}
  return String(candidate) === String(defaultPass);
}

export async function saveAdminPassword(newPlain) {
  const rec = hashPasswordScrypt(newPlain);
  await writeBlobJson(PASS_BLOB_PATH, rec);
}

export async function deleteBlobUrls(urls) {
  if (!hasBlobToken()) return;
  const targets = (urls || []).filter(
    (u) => typeof u === 'string' && u.includes('.blob.vercel-storage.com')
  );
  if (targets.length === 0) return;
  try {
    await del(targets);
  } catch {}
}

export async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}
