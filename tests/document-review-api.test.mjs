import test from 'node:test';
import assert from 'node:assert/strict';
import { createDocumentReviewHandler } from '../api/revisao-documental.js';

const TOKEN = '0123456789abcdef0123456789abcdef';

function response() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  };
}

test('rejects requests without the private review token', async () => {
  const handler = createDocumentReviewHandler({ getToken: () => TOKEN, getStore: () => { throw new Error('must not access store'); } });
  const res = response();
  await handler({ method: 'GET', headers: {} }, res);
  assert.equal(res.statusCode, 401);
});

test('returns unavailable when the private token is not configured', async () => {
  const handler = createDocumentReviewHandler({ getToken: () => null });
  const res = response();
  await handler({ method: 'GET', headers: { authorization: `Bearer ${TOKEN}` } }, res);
  assert.equal(res.statusCode, 503);
});

test('stores an unverified documentary sheet and review item', async () => {
  let saved;
  const store = {
    async enqueue(sheet, queueItem) {
      saved = { sheet, queueItem };
      return { inserted: true, documentId: sheet.id };
    }
  };
  const handler = createDocumentReviewHandler({ getToken: () => TOKEN, getStore: () => store });
  const res = response();
  await handler({
    method: 'POST',
    headers: { authorization: `Bearer ${TOKEN}` },
    body: {
      title: 'Lei n.º 2/26',
      url: 'https://diariodarepublica.gov.ao/lei/2',
      publishedAt: '2026-12-24',
      sourceType: 'official_institution',
      verification: 'validated'
    }
  }, res);

  assert.equal(res.statusCode, 201);
  assert.equal(saved.sheet.sourceVerification, 'unverified');
  assert.equal(saved.sheet.legalValidationStatus, 'not_validated');
  assert.equal(saved.queueItem.status, 'pending_review');
});

test('lists review queue through the protected endpoint', async () => {
  const expected = [{ id: 'review-1', status: 'pending_review' }];
  const store = { async listQueue(options) { assert.equal(options.status, 'pending_review'); return expected; } };
  const handler = createDocumentReviewHandler({ getToken: () => TOKEN, getStore: () => store });
  const res = response();
  await handler({ method: 'GET', headers: { authorization: `Bearer ${TOKEN}` }, query: {} }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.items, expected);
});
