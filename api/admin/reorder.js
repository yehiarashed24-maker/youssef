import {
  readJsonBody,
  readPortfolio,
  requireAuth,
  setCors,
  writePortfolio,
} from '../_lib/store.js';

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!requireAuth(req, res)) return;

  try {
    const body = await readJsonBody(req);
    const orderedIds = Array.isArray(body?.orderedIds) ? body.orderedIds : [];
    const data = await readPortfolio();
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
    await writePortfolio(data);
    return res.status(200).json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Reorder failed.' });
  }
}
