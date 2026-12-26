import test from 'node:test';
import assert from 'node:assert/strict';
import { createAgentStatusHandler } from '../api/agente-status.js';

const TOKEN = '0123456789abcdef0123456789abcdef';

function response() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    status(code) { this.statusCode = code; return this; },
    setHeader(name, value) { this.headers[name] = value; },
    json(body) { this.body = body; return this; }
  };
}

test('rejects unauthenticated agent status requests without querying the database', async () => {
  let queried = false;
  const handler = createAgentStatusHandler({
    getToken: () => TOKEN,
    getPool: () => ({ query: async () => { queried = true; return { rows: [] }; } })
  });
  const res = response();
  await handler({ method: 'GET', headers: {} }, res);
  assert.equal(res.statusCode, 401);
  assert.equal(queried, false);
});

test('returns read-only Nhost connectivity and required table status', async () => {
  let sql = '';
  const pool = {
    async query(statement) {
      sql = String(statement);
      return { rows: [{
        connected: true,
        database: 'decreto',
        schema: 'public',
        intakeTable: true,
        reviewQueueTable: true
      }] };
    }
  };
  const handler = createAgentStatusHandler({
    getToken: () => TOKEN,
    getPool: () => pool
  });
  const res = response();
  await handler({ method: 'GET', headers: { authorization: `Bearer ${TOKEN}` } }, res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, {
    ok: true,
    database: { connected: true, schema: 'public' },
    documentReview: { intakeTable: true, reviewQueueTable: true }
  });
  assert.match(sql, /to_regclass/);
  assert.doesNotMatch(sql, /INSERT|UPDATE|DELETE|CREATE|ALTER|DROP/i);
  assert.equal(JSON.stringify(res.body).includes('decreto'), false);
});

test('does not disclose database error details', async () => {
  const handler = createAgentStatusHandler({
    getToken: () => TOKEN,
    getPool: () => ({ query: async () => { throw new Error('password=secret host=db.internal'); } })
  });
  const res = response();
  await handler({ method: 'GET', headers: { authorization: `Bearer ${TOKEN}` } }, res);

  assert.equal(res.statusCode, 503);
  assert.deepEqual(res.body, { ok: false, error: 'database_unavailable' });
});

test('rejects methods other than GET', async () => {
  const handler = createAgentStatusHandler({ getToken: () => TOKEN });
  const res = response();
  await handler({ method: 'POST', headers: { authorization: `Bearer ${TOKEN}` } }, res);
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers.Allow, 'GET');
});
