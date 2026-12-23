import test from 'node:test';
import assert from 'node:assert/strict';
import { searchLegalProvisions } from '../src/legal-repository.mjs';

test('requires an explicit validated-source status', async () => {
  const db = { query: async () => { throw new Error('must not query'); } };
  await assert.rejects(
    searchLegalProvisions(db, { query: 'registo de nascimento' }),
    /sourceValidationStatus/
  );
});

test('searches only verified versions and the configured source status', async () => {
  let captured;
  const expectedRows = [{ official_title: 'Lei de exemplo', provision_number: '1' }];
  const db = {
    query: async (sql, values) => {
      captured = { sql, values };
      return { rows: expectedRows };
    }
  };

  const rows = await searchLegalProvisions(db, {
    query: 'registo de nascimento',
    sourceValidationStatus: 'VALIDATED',
    limit: 4
  });

  assert.deepEqual(rows, expectedRows);
  assert.deepEqual(captured.values, ['registo de nascimento', 'VALIDATED', 4]);
  assert.match(captured.sql, /legal_versions lv/);
  assert.match(captured.sql, /lv\.verified\s*=\s*TRUE/i);
  assert.match(captured.sql, /ls\.validation_status\s*=\s*\$2/);
  assert.match(captured.sql, /la\.jurisdiction\s*=\s*'AO'/);
  assert.match(captured.sql, /legal_provisions lp/);
});

test('rejects blank questions without querying the database', async () => {
  const db = { query: async () => { throw new Error('must not query'); } };
  await assert.rejects(
    searchLegalProvisions(db, {
      query: '   ',
      sourceValidationStatus: 'VALIDATED'
    }),
    /query/
  );
});

import { getSourceValidationStatus } from '../src/nhost-db.mjs';

test('uses the documented internal validation status when no override is supplied', () => {
  const previous = process.env.LEGAL_SOURCE_VALIDATION_STATUS;
  delete process.env.LEGAL_SOURCE_VALIDATION_STATUS;
  try {
    assert.equal(getSourceValidationStatus(), 'validated');
  } finally {
    if (previous === undefined) delete process.env.LEGAL_SOURCE_VALIDATION_STATUS;
    else process.env.LEGAL_SOURCE_VALIDATION_STATUS = previous;
  }
});

test('allows an explicit validation status override', () => {
  const previous = process.env.LEGAL_SOURCE_VALIDATION_STATUS;
  process.env.LEGAL_SOURCE_VALIDATION_STATUS = 'reviewed';
  try {
    assert.equal(getSourceValidationStatus(), 'reviewed');
  } finally {
    if (previous === undefined) delete process.env.LEGAL_SOURCE_VALIDATION_STATUS;
    else process.env.LEGAL_SOURCE_VALIDATION_STATUS = previous;
  }
});
