import {
  hasBlobToken,
  hydrateProfile,
  hydrateWork,
  readPortfolio,
  setCors,
} from './_lib/store.js';

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  const data = await readPortfolio();
  const sorted = [...data.works].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  return res.status(200).json({
    works: sorted.map(hydrateWork),
    profile: hydrateProfile(data.profile),
    uploadMode: 'blob',
    storageReady: hasBlobToken(),
  });
}
