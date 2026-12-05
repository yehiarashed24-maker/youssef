import {
  readJsonBody,
  requireAuth,
  saveAdminPassword,
  setCors,
  signToken,
  verifyAdminPassword,
} from '../_lib/store.js';

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'PUT') return res.status(405).json({ error: 'Method not allowed' });
  if (!requireAuth(req, res)) return;

  const body = await readJsonBody(req);
  const currentPassword = String(body?.currentPassword || '');
  const newPassword = String(body?.newPassword || '');

  if (newPassword.length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters.' });
  }

  const valid = await verifyAdminPassword(currentPassword);
  if (!valid) {
    return res.status(400).json({ error: 'Current password is incorrect.' });
  }

  try {
    await saveAdminPassword(newPassword);
    return res.status(200).json({ ok: true, token: signToken() });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Could not update password.' });
  }
}
