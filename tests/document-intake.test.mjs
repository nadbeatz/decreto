import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectDocumentCandidate } from '../src/document-intake.mjs';

const pdf = Buffer.from('%PDF-1.7\nfixture');

test('accepts only PDF responses from an allowlisted official host and keeps them pending', () => {
  const result = inspectDocumentCandidate({
    url: 'https://www.diariodarepublica.gov.ao/documento.pdf',
    contentType: 'application/pdf',
    bytes: pdf
  });
  assert.equal(result.status, 'pending');
  assert.equal(result.sourceHost, 'www.diariodarepublica.gov.ao');
  assert.match(result.sha256, /^[a-f0-9]{64}$/);
  assert.equal(result.eligibleForIngestion, false);
});

test('rejects non-HTTPS URLs', () => {
  assert.throws(() => inspectDocumentCandidate({
    url: 'http://www.diariodarepublica.gov.ao/documento.pdf',
    contentType: 'application/pdf',
    bytes: pdf
  }), /HTTPS/);
});

test('rejects non-official hosts', () => {
  assert.throws(() => inspectDocumentCandidate({
    url: 'https://lex.ao/documento.pdf',
    contentType: 'application/pdf',
    bytes: pdf
  }), /allowlist/);
});

test('rejects non-PDF content types and invalid PDF signatures', () => {
  assert.throws(() => inspectDocumentCandidate({
    url: 'https://www.diariodarepublica.gov.ao/documento.pdf',
    contentType: 'text/html',
    bytes: pdf
  }), /PDF/);
  assert.throws(() => inspectDocumentCandidate({
    url: 'https://www.diariodarepublica.gov.ao/documento.pdf',
    contentType: 'application/pdf',
    bytes: Buffer.from('<html>not a PDF</html>')
  }), /signature/);
});

test('rejects empty or oversized payloads', () => {
  assert.throws(() => inspectDocumentCandidate({
    url: 'https://www.diariodarepublica.gov.ao/documento.pdf',
    contentType: 'application/pdf',
    bytes: Buffer.alloc(0)
  }), /empty/);
  assert.throws(() => inspectDocumentCandidate({
    url: 'https://www.diariodarepublica.gov.ao/documento.pdf',
    contentType: 'application/pdf',
    bytes: Buffer.alloc(11),
    maxBytes: 10
  }), /limit/);
});
