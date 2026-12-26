import { timingSafeEqual } from 'node:crypto';
import { createDocumentSheet, createReviewQueueItem } from '../src/document-workflow.mjs';
import { getDatabase } from '../src/nhost-db.mjs';
import { createNhostDocumentStore } from '../src/nhost-document-store.mjs';

function authorized(req, token) {
  if (typeof token !== 'string' || token.length < 32) return false;
  const header = String(req.headers?.authorization ?? '');
  const match = /^Bearer (.+)$/i.exec(header);
  if (!match) return false;
  const supplied = Buffer.from(match[1]);
  const expected = Buffer.from(token);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

export function createDocumentReviewHandler({
  getStore = () => createNhostDocumentStore({ pool: getDatabase() }),
  getToken = () => process.env.DOCUMENT_REVIEW_API_TOKEN
} = {}) {
  return async function handler(req, res) {
    const token = getToken();
    if (!token || token.length < 32) {
      return res.status(503).json({ erro: 'A API privada da fila de revisão ainda não está configurada.' });
    }
    if (!authorized(req, token)) {
      return res.status(401).json({ erro: 'Acesso não autorizado.' });
    }

    try {
      const store = getStore();
      if (req.method === 'GET') {
        const status = req.query?.status === 'all' ? null : String(req.query?.status ?? 'pending_review');
        const limit = Number.parseInt(String(req.query?.limit ?? '50'), 10);
        const items = await store.listQueue({ status, limit });
        return res.status(200).json({ items });
      }

      if (req.method === 'POST') {
        const body = req.body && typeof req.body === 'object' ? req.body : {};
        const candidate = { ...body, verification: 'unverified' };
        const sheet = createDocumentSheet(candidate);
        const queueItem = createReviewQueueItem(sheet);
        const result = await store.enqueue(sheet, queueItem);
        return res.status(result.inserted ? 201 : 200).json({
          inserted: result.inserted,
          documentId: result.documentId,
          sheet: result.inserted ? sheet : undefined,
          queueItem: result.inserted ? queueItem : undefined,
          legalValidationStatus: 'not_validated'
        });
      }

      res.setHeader('Allow', 'GET, POST');
      return res.status(405).json({ erro: 'Método não permitido.' });
    } catch (error) {
      console.error('[api/revisao-documental]', error.message);
      const status = error.statusCode || 500;
      return res.status(status).json({
        erro: status === 503
          ? 'A base de dados documental ainda não está configurada.'
          : 'Não foi possível processar a fila de revisão documental.'
      });
    }
  };
}

export default createDocumentReviewHandler();
