import { timingSafeEqual } from 'node:crypto';
import { getDatabase } from '../src/nhost-db.mjs';

function authorized(req, token) {
  if (typeof token !== 'string' || token.length < 32) return false;
  const match = /^Bearer (.+)$/i.exec(String(req.headers?.authorization ?? ''));
  if (!match) return false;
  const supplied = Buffer.from(match[1]);
  const expected = Buffer.from(token);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

export function createAgentStatusHandler({
  getToken = () => process.env.DOCUMENT_REVIEW_API_TOKEN,
  getPool = () => getDatabase()
} = {}) {
  return async function handler(req, res) {
    const token = getToken();
    if (!token || token.length < 32) {
      return res.status(503).json({ ok: false, error: 'agent_not_configured' });
    }
    if (!authorized(req, token)) {
      return res.status(401).json({ ok: false, error: 'unauthorized' });
    }
    if (req.method !== 'GET') {
      res.setHeader?.('Allow', 'GET');
      return res.status(405).json({ ok: false, error: 'method_not_allowed' });
    }

    try {
      const { rows } = await getPool().query(`
        SELECT
          current_schema() AS schema,
          to_regclass('public.document_intake_records') IS NOT NULL AS "intakeTable",
          to_regclass('public.legal_review_queue') IS NOT NULL AS "reviewQueueTable"
      `);
      const state = rows?.[0] ?? {};
      return res.status(200).json({
        ok: true,
        database: { connected: true, schema: state.schema ?? null },
        documentReview: {
          intakeTable: state.intakeTable === true,
          reviewQueueTable: state.reviewQueueTable === true
        }
      });
    } catch (error) {
      // Keep secrets and provider-specific connection details out of the HTTP response.
      console.error('[api/agente-status] database check failed', {
        code: typeof error?.code === 'string' ? error.code : 'unknown'
      });
      return res.status(503).json({ ok: false, error: 'database_unavailable' });
    }
  };
}

export default createAgentStatusHandler();
