import { getPublicRuntimeConfig } from '../src/auth-flow.mjs';

export default function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  try {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json(getPublicRuntimeConfig(process.env));
  } catch (error) {
    console.error('[api/config]', error.message);
    return res.status(500).json({ error: 'Invalid public runtime configuration' });
  }
}
