export default async function handler(_req, res) {
  return res.status(200).json({
    ok: true,
    service: 'decreto.ao-api',
    databaseConfigured: Boolean(process.env.NHOST_DATABASE_URL),
    legalValidationConfigured: true,
    legalSourceValidationStatus: process.env.LEGAL_SOURCE_VALIDATION_STATUS?.trim() || 'validated',
    aiConfigured: Boolean(process.env.ANTHROPIC_API_KEY && (process.env.ANTHROPIC_MODEL || process.env.MODEL))
  });
}
