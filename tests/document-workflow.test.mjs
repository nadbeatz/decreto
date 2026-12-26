import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDocumentSheet,
  createReviewQueueItem,
  createPersistentDeduplicator
} from '../src/document-workflow.mjs';

test('creates a documentary sheet without inventing unavailable legal metadata', () => {
  const sheet = createDocumentSheet({
    title: 'Lei sobre o Registo Civil',
    url: 'https://diariodarepublica.gov.ao/dr/i-serie/2026/244',
    excerpt: 'Publicação no Diário da República.',
    publishedAt: '2026-12-24',
    sourceType: 'official_institution',
    verification: 'unverified'
  });

  assert.equal(sheet.title, 'Lei sobre o Registo Civil');
  assert.equal(sheet.institution, 'Diário da República');
  assert.equal(sheet.publicationDate, '2026-12-24');
  assert.equal(sheet.officialUrl, 'https://diariodarepublica.gov.ao/dr/i-serie/2026/244');
  assert.equal(sheet.legalValidationStatus, 'not_validated');
  assert.equal(sheet.legalMetadata.actNumber, null);
  assert.equal(sheet.legalMetadata.pages, null);
  assert.ok(sheet.missingFields.includes('actNumber'));
  assert.ok(sheet.missingFields.includes('pages'));
});

test('normalizes duplicate identity from institution, number, year, date and URL', () => {
  const first = createDocumentSheet({
    title: 'Decreto Presidencial n.º 10/26',
    url: 'https://www.diariodarepublica.gov.ao/doc/10#page=1',
    excerpt: 'Decreto Presidencial n.º 10/26',
    institution: 'Diário da República',
    actNumber: '10/26',
    publicationDate: '2026-12-24'
  });
  const second = createDocumentSheet({
    title: 'Decreto Presidencial n.º 10/26',
    url: 'https://diariodarepublica.gov.ao/doc/10',
    institution: 'Diário da República',
    actNumber: '10/26',
    publicationDate: '2026-12-24'
  });
  assert.equal(first.deduplicationKey, second.deduplicationKey);
});

test('creates a review queue item that remains pending and unvalidated', () => {
  const sheet = createDocumentSheet({
    title: 'Acórdão do Tribunal Constitucional',
    url: 'https://tribunalconstitucional.ao/jurisprudencia/123',
    excerpt: 'Acórdão sobre direitos fundamentais.',
    sourceType: 'official_institution',
    verification: 'unverified'
  });
  const item = createReviewQueueItem(sheet);
  assert.equal(item.status, 'pending_review');
  assert.equal(item.legalValidationStatus, 'not_validated');
  assert.equal(item.documentId, sheet.id);
  assert.equal(item.theme, 'justica_constitucional');
  assert.ok(['high', 'normal'].includes(item.priority));
});

test('uses an atomic persistent-store claim and reports duplicates on later runs', async () => {
  const entries = new Map();
  const store = {
    async claim(key, value) {
      if (entries.has(key)) return false;
      entries.set(key, value);
      return true;
    }
  };
  const deduplicator = createPersistentDeduplicator({ store });
  const sheet = createDocumentSheet({
    title: 'Lei n.º 1/26',
    url: 'https://diariodarepublica.gov.ao/lei/1',
    institution: 'Diário da República',
    actNumber: '1/26',
    publicationDate: '2026-12-24'
  });

  assert.equal(await deduplicator.claim(sheet), true);
  assert.equal(await deduplicator.claim(sheet), false);
  assert.equal(entries.size, 1);
});

test('fails closed when a persistent atomic store is not configured', async () => {
  const deduplicator = createPersistentDeduplicator();
  await assert.rejects(deduplicator.claim({ deduplicationKey: 'key' }), /persistent store/i);
});
