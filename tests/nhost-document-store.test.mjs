import test from 'node:test';
import assert from 'node:assert/strict';
import { createNhostDocumentStore } from '../src/nhost-document-store.mjs';

function fakePool({ conflict = false } = {}) {
  const calls = [];
  const client = {
    async query(sql, params = []) {
      calls.push({ sql: String(sql), params });
      if (/INSERT INTO document_intake_records/.test(sql)) {
        return { rows: conflict ? [] : [{ id: params[0] }] };
      }
      return { rows: [] };
    },
    release() { calls.push({ release: true }); }
  };
  return { calls, async connect() { return client; } };
}

const sheet = {
  id: 'doc-1',
  deduplicationKey: 'dedup-1',
  title: 'Lei n.º 1/26',
  institution: 'Diário da República',
  officialUrl: 'https://diariodarepublica.gov.ao/lei/1',
  publicationDate: '2026-12-24',
  excerpt: 'Texto de teste',
  sourceType: 'official_institution',
  sourceVerification: 'unverified',
  legalValidationStatus: 'not_validated',
  status: 'awaiting_review',
  theme: 'registo_civil',
  legalMetadata: { actNumber: '1/26', pages: null },
  missingFields: ['pages'],
  discoveredAt: '2026-12-24T10:00:00.000Z'
};
const queueItem = {
  id: 'review-1',
  documentId: 'doc-1',
  title: sheet.title,
  institution: sheet.institution,
  officialUrl: sheet.officialUrl,
  theme: sheet.theme,
  priority: 'high',
  status: 'pending_review',
  legalValidationStatus: 'not_validated',
  missingFields: ['pages'],
  createdAt: '2026-12-24T10:00:00.000Z'
};

test('persists documentary sheet and review queue item in one transaction', async () => {
  const pool = fakePool();
  const store = createNhostDocumentStore({ pool });
  const result = await store.enqueue(sheet, queueItem);

  assert.equal(result.inserted, true);
  assert.equal(result.documentId, 'doc-1');
  assert.ok(pool.calls.some(call => /BEGIN/.test(call.sql)));
  assert.ok(pool.calls.some(call => /INSERT INTO document_intake_records/.test(call.sql)));
  assert.ok(pool.calls.some(call => /INSERT INTO legal_review_queue/.test(call.sql)));
  assert.ok(pool.calls.some(call => /COMMIT/.test(call.sql)));
  assert.equal(pool.calls.some(call => /ROLLBACK/.test(call.sql)), false);
  assert.equal(pool.calls.at(-1).release, true);
});

test('returns duplicate without creating a second review item', async () => {
  const pool = fakePool({ conflict: true });
  const store = createNhostDocumentStore({ pool });
  const result = await store.enqueue(sheet, queueItem);

  assert.equal(result.inserted, false);
  assert.equal(pool.calls.some(call => /INSERT INTO legal_review_queue/.test(call.sql)), false);
  assert.ok(pool.calls.some(call => /COMMIT/.test(call.sql)));
});

test('rolls back if queue insertion fails', async () => {
  const pool = fakePool();
  const client = await pool.connect();
  const originalQuery = client.query;
  client.query = async (sql, params) => {
    if (/INSERT INTO legal_review_queue/.test(sql)) throw new Error('queue unavailable');
    return originalQuery(sql, params);
  };
  pool.connect = async () => client;

  const store = createNhostDocumentStore({ pool });
  await assert.rejects(store.enqueue(sheet, queueItem), /queue unavailable/);
  assert.ok(pool.calls.some(call => /ROLLBACK/.test(call.sql)));
  assert.equal(pool.calls.some(call => /COMMIT/.test(call.sql)), false);
  assert.equal(pool.calls.at(-1).release, true);
});

test('rejects incomplete records before opening a database transaction', async () => {
  const pool = fakePool();
  const store = createNhostDocumentStore({ pool });
  await assert.rejects(store.enqueue({ ...sheet, deduplicationKey: '' }, queueItem), /deduplication key/i);
  assert.equal(pool.calls.length, 0);
});
