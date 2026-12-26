import { timingSafeEqual } from 'node:crypto';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import { getDatabase } from './nhost-db.mjs';
import { createNhostDocumentStore } from './nhost-document-store.mjs';

function authorized(req, token) {
  if (typeof token !== 'string' || token.length < 32) return false;
  const match = /^Bearer (.+)$/i.exec(String(req.headers?.authorization ?? ''));
  if (!match) return false;
  const supplied = Buffer.from(match[1]);
  const expected = Buffer.from(token);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

function createDecretoServer({ getStore }) {
  const server = new McpServer({ name: 'decreto-ao', version: '1.0.0' });

  server.registerTool(
    'decreto_status',
    {
      title: 'Estado do decreto.ao',
      description: 'Verifica a disponibilidade da base documental e das tabelas de revisão. Operação apenas de leitura.',
      inputSchema: {}
    },
    async () => {
      const { rows } = await getDatabase().query(`
        SELECT
          current_schema() AS schema,
          to_regclass('public.document_intake_records') IS NOT NULL AS "intakeTable",
          to_regclass('public.legal_review_queue') IS NOT NULL AS "reviewQueueTable"
      `);
      const state = rows?.[0] ?? {};
      return {
        content: [{ type: 'text', text: JSON.stringify({
          ok: true,
          database: { connected: true, schema: state.schema ?? null },
          documentReview: {
            intakeTable: state.intakeTable === true,
            reviewQueueTable: state.reviewQueueTable === true
          }
        }) }]
      };
    }
  );

  server.registerTool(
    'listar_fila_revisao',
    {
      title: 'Listar fila de revisão documental',
      description: 'Consulta documentos pendentes de revisão humana. Não valida nem ingere legislação.',
      inputSchema: {
        status: z.enum(['pending_review', 'in_review', 'approved', 'rejected', 'needs_information', 'all']).default('pending_review'),
        limit: z.number().int().min(1).max(100).default(50)
      }
    },
    async ({ status, limit }) => {
      const items = await getStore().listQueue({ status: status === 'all' ? null : status, limit });
      return {
        content: [{ type: 'text', text: JSON.stringify({
          items,
          legalValidationStatus: 'not_validated',
          notice: 'Consulta apenas de leitura. A revisão e validação jurídica exigem intervenção humana.'
        }) }]
      };
    }
  );

  return server;
}

export function createMcpHttpHandler({
  token = process.env.DOCUMENT_REVIEW_API_TOKEN,
  getStore = () => createNhostDocumentStore({ pool: getDatabase() }),
  createServer = () => createDecretoServer({ getStore })
} = {}) {
  return async function handler(req, res) {
    if (!token || token.length < 32) {
      return res.status(503).json({ error: 'mcp_not_configured' });
    }
    if (!authorized(req, token)) {
      return res.status(401).json({ error: 'unauthorized' });
    }
    if (req.method !== 'POST' && req.method !== 'GET') {
      res.setHeader?.('Allow', 'GET, POST');
      return res.status(405).json({ error: 'method_not_allowed' });
    }

    const server = createServer();
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true
    });
    await server.connect(transport);
    try {
      await transport.handleRequest(req, res, req.method === 'POST' ? req.body : undefined);
    } finally {
      await transport.close();
      await server.close();
    }
  };
}

export default createMcpHttpHandler();
