import crypto from 'node:crypto';
import {
  deleteBlobUrls,
  hydrateWork,
  readJsonBody,
  readPortfolio,
  requireAuth,
  setCors,
  writePortfolio,
} from '../_lib/store.js';

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (!requireAuth(req, res)) return;

  try {
    if (req.method === 'POST') {
      const body = await readJsonBody(req);
      const title = String(body?.title || '').trim();
      const mediaUrl = String(body?.mediaUrl || '').trim();
      const remoteUrl = String(body?.remoteUrl || '').trim();

      if (!title) return res.status(400).json({ error: 'Title is required.' });
      if (!mediaUrl && !remoteUrl) {
        return res.status(400).json({ error: 'Media file or direct URL is required.' });
      }

      const data = await readPortfolio();
      const item = {
        id: `work_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        title,
        place: String(body?.place || '').trim(),
        category: String(body?.category || 'Cinema & Docs').trim(),
        year: String(body?.year || new Date().getFullYear()).trim(),
        note: String(body?.note || '').trim(),
        featured: Boolean(body?.featured),
        mediaType: body?.mediaType === 'video' ? 'video' : 'image',
        mediaUrl,
        posterUrl: String(body?.posterUrl || '').trim(),
        remoteUrl: mediaUrl ? '' : remoteUrl,
        remotePosterUrl: body?.posterUrl ? '' : String(body?.remotePosterUrl || '').trim(),
        order: data.works.length,
        createdAt: Date.now(),
      };

      data.works.push(item);
      await writePortfolio(data);
      return res.status(201).json({ work: hydrateWork(item) });
    }

    if (req.method === 'PATCH') {
      const body = await readJsonBody(req);
      const id = String(req.query?.id || body?.id || '').trim();
      if (!id) return res.status(400).json({ error: 'Missing work id.' });

      const data = await readPortfolio();
      const idx = data.works.findIndex((w) => w.id === id);
      if (idx === -1) return res.status(404).json({ error: 'Work not found.' });

      const existing = data.works[idx];
      const toDelete = [];

      let mediaUrl = existing.mediaUrl || '';
      let posterUrl = existing.posterUrl || '';
      let remoteUrl = existing.remoteUrl || '';
      let remotePosterUrl = existing.remotePosterUrl || '';

      if (body?.mediaUrl && body.mediaUrl !== mediaUrl) {
        if (mediaUrl) toDelete.push(mediaUrl);
        mediaUrl = String(body.mediaUrl).trim();
        remoteUrl = '';
      } else if (typeof body?.remoteUrl === 'string' && body.remoteUrl.trim()) {
        if (mediaUrl) toDelete.push(mediaUrl);
        mediaUrl = '';
        remoteUrl = body.remoteUrl.trim();
      }

      if (body?.posterUrl && body.posterUrl !== posterUrl) {
        if (posterUrl) toDelete.push(posterUrl);
        posterUrl = String(body.posterUrl).trim();
        remotePosterUrl = '';
      } else if (typeof body?.remotePosterUrl === 'string' && body.remotePosterUrl.trim()) {
        if (posterUrl) toDelete.push(posterUrl);
        posterUrl = '';
        remotePosterUrl = body.remotePosterUrl.trim();
      }

      const updated = {
        ...existing,
        title: body?.title !== undefined ? String(body.title).trim() : existing.title,
        place: body?.place !== undefined ? String(body.place).trim() : existing.place,
        category: body?.category !== undefined ? String(body.category).trim() : existing.category,
        year: body?.year !== undefined ? String(body.year).trim() : existing.year,
        note: body?.note !== undefined ? String(body.note).trim() : existing.note,
        featured: body?.featured !== undefined ? Boolean(body.featured) : existing.featured,
        mediaType:
          body?.mediaType === 'video' || body?.mediaType === 'image'
            ? body.mediaType
            : existing.mediaType,
        mediaUrl,
        posterUrl,
        remoteUrl,
        remotePosterUrl,
      };

      data.works[idx] = updated;
      await writePortfolio(data);
      if (toDelete.length > 0) await deleteBlobUrls(toDelete);

      return res.status(200).json({ work: hydrateWork(updated) });
    }

    if (req.method === 'DELETE') {
      const id = String(req.query?.id || '').trim();
      if (!id) return res.status(400).json({ error: 'Missing work id.' });

      const data = await readPortfolio();
      const idx = data.works.findIndex((w) => w.id === id);
      if (idx === -1) return res.status(404).json({ error: 'Work not found.' });

      const [removed] = data.works.splice(idx, 1);
      data.works.forEach((w, i) => {
        w.order = i;
      });
      await writePortfolio(data);
      await deleteBlobUrls([removed.mediaUrl, removed.posterUrl]);

      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Server error.' });
  }
}
