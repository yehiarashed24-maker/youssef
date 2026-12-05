import { handleUpload } from '@vercel/blob/client';
import { getBearerToken, hasBlobToken, readJsonBody, setCors, verifyToken } from '../_lib/store.js';

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  if (!hasBlobToken()) {
    return res.status(500).json({
      error:
        'Vercel Blob is not connected. In Vercel Dashboard go to Storage → Create Blob Store and connect it to this project.',
    });
  }

  const body = await readJsonBody(req);

  try {
    const jsonResponse = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async (_pathname, clientPayload) => {
        let token = getBearerToken(req);
        if (!token && clientPayload) {
          try {
            const parsed = JSON.parse(clientPayload);
            if (parsed?.token) token = parsed.token;
          } catch {}
        }
        if (!verifyToken(token)) {
          throw new Error('Unauthorized');
        }
        return {
          allowedContentTypes: [
            'image/jpeg',
            'image/png',
            'image/webp',
            'image/avif',
            'image/gif',
            'video/mp4',
            'video/quicktime',
            'video/webm',
            'video/x-m4v',
            'video/ogg',
          ],
          addRandomSuffix: true,
        };
      },
      onUploadCompleted: async () => {},
    });

    return res.status(200).json(jsonResponse);
  } catch (err) {
    const status = err?.message === 'Unauthorized' ? 401 : 400;
    return res.status(status).json({ error: err?.message || 'Upload token error.' });
  }
}
