import test from 'node:test';
import assert from 'node:assert/strict';
import { createWebSourcesHandler } from '../api/fontes-web.js';

function responseRecorder() {
  return {
    statusCode: 200,
    headers: {},
    body: undefined,
    setHeader(name, value) { this.headers[name] = value; return this; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; }
  };
}

test('rejects non-GET requests', async () => {
  const res = responseRecorder();
  await createWebSourcesHandler({ search: async () => [] })({ method: 'POST' }, res);
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers.Allow, 'GET');
});

test('requires a search query', async () => {
  const res = responseRecorder();
  await createWebSourcesHandler({ search: async () => [] })({ method: 'GET', query: {} }, res);
  assert.equal(res.statusCode, 400);
});

test('returns external results separately and marks them unverified', async () => {
  const expected = [{ title: 'Diário da República', url: 'https://example.gov.ao', verification: 'unverified' }];
  let calledWith;
  const res = responseRecorder();
  await createWebSourcesHandler({ search: async (query, options) => { calledWith = { query, options }; return expected; } })(
    { method: 'GET', query: { q: 'Lei do Registo Civil' } }, res
  );
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.fontes_externas, expected);
  assert.equal(res.body.estado_validacao, 'nao_verificado');
  assert.match(res.body.aviso, /não são inseridos no corpus jurídico/);
  assert.deepEqual(calledWith, { query: 'Lei do Registo Civil', options: { maxResults: 8, jurisdiction: 'AO' } });
});

test('does not expose provider errors to clients', async () => {
  const res = responseRecorder();
  await createWebSourcesHandler({ search: async () => { const e = new Error('secret provider detail'); e.statusCode = 503; throw e; } })(
    { method: 'GET', query: { q: 'legislação' } }, res
  );
  assert.equal(res.statusCode, 503);
  assert.doesNotMatch(res.body.erro, /secret provider detail/);
});
