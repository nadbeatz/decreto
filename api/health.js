import { getSourceValidationStatus } from '../src/nhost-db.mjs';

export default async function handler(_req, res) {
  const sourceValidationStatus = getSourceValidationStatus();
  return res.status(200).json({
    ok: true,
    service: 'decreto.ao-api',
    databaseConfigured: Boolean(process.env.NHOST_DATABASE_URL),
    legalValidationConfigured: Boolean(sourceValidationStatus),
    legalSourceValidationStatus: sourceValidationStatus,
    aiProvider: 'groq',
    aiConfigured: Boolean(process.env.GROQ_API_KEY?.trim())
  });
}
