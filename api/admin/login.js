import { readJsonBody, setCors, signToken, verifyAdminPassword } from '../_lib/store.js';

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const body = await readJsonBody(req);
  const password = String(body?.password || '');

  const ok = await verifyAdminPassword(password);
  if (!ok) {
    return res.status(401).json({ error: 'Incorrect password.' });
  }

  return res.status(200).json({ token: signToken() });
}
