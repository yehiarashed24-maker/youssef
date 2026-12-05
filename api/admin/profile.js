import {
  DEFAULT_PROFILE,
  deleteBlobUrls,
  hydrateProfile,
  readJsonBody,
  readPortfolio,
  requireAuth,
  setCors,
  writePortfolio,
} from '../_lib/store.js';

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'PUT') return res.status(405).json({ error: 'Method not allowed' });
  if (!requireAuth(req, res)) return;

  try {
    const body = await readJsonBody(req);
    const data = await readPortfolio();
    const prev = data.profile || { ...DEFAULT_PROFILE };
    const toDelete = [];

    let portraitUrl = prev.portraitUrl || DEFAULT_PROFILE.portraitUrl;
    let portraitRemoved = Boolean(prev.portraitRemoved);

    if (body?.portraitUrl && body.portraitUrl !== prev.portraitUrl) {
      if (prev.portraitUrl) toDelete.push(prev.portraitUrl);
      portraitUrl = String(body.portraitUrl).trim();
      portraitRemoved = false;
    } else if (body?.removePortrait === true) {
      if (prev.portraitUrl) toDelete.push(prev.portraitUrl);
      portraitUrl = '';
      portraitRemoved = true;
    }

    data.profile = {
      ...DEFAULT_PROFILE,
      ...prev,
      name: body?.name !== undefined ? String(body.name).trim() : prev.name,
      role: body?.role !== undefined ? String(body.role).trim() : prev.role,
      location: body?.location !== undefined ? String(body.location).trim() : prev.location,
      phone: body?.phone !== undefined ? String(body.phone).trim() : prev.phone,
      email: body?.email !== undefined ? String(body.email).trim() : prev.email,
      intro: body?.intro !== undefined ? String(body.intro).trim() : prev.intro,
      bio1: body?.bio1 !== undefined ? String(body.bio1).trim() : prev.bio1,
      bio2: body?.bio2 !== undefined ? String(body.bio2).trim() : prev.bio2,
      portraitUrl,
      portraitRemoved,
    };

    await writePortfolio(data);
    if (toDelete.length > 0) await deleteBlobUrls(toDelete);

    return res.status(200).json({ profile: hydrateProfile(data.profile) });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Could not save profile.' });
  }
}
