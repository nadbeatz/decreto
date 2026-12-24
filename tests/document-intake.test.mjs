import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectDocumentCandidate, collectOfficialPdf } from '../src/document-intake.mjs';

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
  }), /application\/pdf/);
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

test('downloads an allowlisted PDF without following redirects and leaves it pending', async () => {
  let requested;
  const result = await collectOfficialPdf(
    'https://www.diariodarepublica.gov.ao/documento.pdf',
    {
      fetchImpl: async (url, options) => {
        requested = { url: String(url), options };
        return new Response(pdf, {
          status: 200,
          headers: { 'content-type': 'application/pdf', 'content-length': String(pdf.length) }
        });
      }
    }
  );
  assert.equal(requested.options.redirect, 'error');
  assert.equal(result.status, 'pending');
  assert.equal(result.eligibleForIngestion, false);
  assert.deepEqual(result.bytes, pdf);
});

test('does not make a request for an unapproved host', async () => {
  let called = false;
  await assert.rejects(
    collectOfficialPdf('https://lex.ao/documento.pdf', {
      fetchImpl: async () => { called = true; }
    }),
    /allowlist/
  );
  assert.equal(called, false);
});

test('rejects a response whose declared size exceeds the limit before reading its body', async () => {
  let bodyRead = false;
  await assert.rejects(
    collectOfficialPdf('https://www.diariodarepublica.gov.ao/documento.pdf', {
      maxBytes: 8,
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        headers: new Headers({
          'content-type': 'application/pdf',
          'content-length': '9'
        }),
        get body() {
          bodyRead = true;
          return new Response(pdf).body;
        }
      })
    }),
    /limit/
  );
  assert.equal(bodyRead, false);
});

test('enforces the size limit while streaming when content-length is absent', async () => {
  const oversized = Buffer.concat([pdf, Buffer.from('more bytes')]);
  await assert.rejects(
    collectOfficialPdf('https://www.diariodarepublica.gov.ao/documento.pdf', {
      maxBytes: 8,
      fetchImpl: async () => new Response(new ReadableStream({
        start(controller) {
          controller.enqueue(oversized);
          controller.close();
        }
      }), {
        headers: { 'content-type': 'application/pdf' }
      })
    }),
    /limit/
  );
});

test('rejects invalid size and timeout configuration', async () => {
  await assert.rejects(
    collectOfficialPdf('https://www.diariodarepublica.gov.ao/documento.pdf', {
      maxBytes: 0,
      fetchImpl: async () => new Response(pdf, {
        headers: { 'content-type': 'application/pdf' }
      })
    }),
    /size limit/
  );
  await assert.rejects(
    collectOfficialPdf('https://www.diariodarepublica.gov.ao/documento.pdf', {
      timeoutMs: 0,
      fetchImpl: async () => new Response(pdf, {
        headers: { 'content-type': 'application/pdf' }
      })
    }),
    /timeout/i
  );
});
