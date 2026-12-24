import { createHash } from 'node:crypto';

const OFFICIAL_HOSTS = new Set([
  'www.diariodarepublica.gov.ao',
  'diariodarepublica.gov.ao',
  'www.imprensanacional.gov.ao',
  'imprensanacional.gov.ao'
]);

const DEFAULT_MAX_BYTES = 25 * 1024 * 1024;

export function inspectDocumentCandidate({
  url,
  contentType,
  bytes,
  maxBytes = DEFAULT_MAX_BYTES
} = {}) {
  if (typeof url !== 'string' || !url.trim()) {
    throw new TypeError('A document URL is required.');
  }

  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new TypeError('Invalid document URL.');
  }

  if (parsed.protocol !== 'https:') {
    throw new TypeError('Only HTTPS document URLs are accepted.');
  }
  if (!OFFICIAL_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new TypeError('Document host is not in the official-source allowlist.');
  }

  const normalizedType = String(contentType ?? '')
    .split(';', 1)[0]
    .trim()
    .toLowerCase();
  if (normalizedType !== 'application/pdf') {
    throw new TypeError('Only application/pdf documents are accepted.');
  }

  const payload = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes ?? []);
  if (payload.length === 0) throw new TypeError('Document payload is empty.');
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1 || payload.length > maxBytes) {
    throw new RangeError('Document exceeds the configured size limit.');
  }
  if (payload.subarray(0, 5).toString('ascii') !== '%PDF-') {
    throw new TypeError('Document does not have a valid PDF signature.');
  }

  return Object.freeze({
    url: parsed.toString(),
    sourceHost: parsed.hostname.toLowerCase(),
    contentType: normalizedType,
    sizeBytes: payload.length,
    sha256: createHash('sha256').update(payload).digest('hex'),
    status: 'pending',
    validationStatus: 'pending',
    eligibleForIngestion: false,
    inspectedAt: new Date().toISOString()
  });
}

export function assertManualValidation(record, reviewer) {
  if (!record || record.status !== 'pending') {
    throw new TypeError('Only pending document records can enter manual review.');
  }
  if (typeof reviewer !== 'string' || !reviewer.trim()) {
    throw new TypeError('A named human reviewer is required.');
  }
  return Object.freeze({
    ...record,
    status: 'awaiting_human_validation',
    reviewer: reviewer.trim(),
    eligibleForIngestion: false
  });
}

/**
 * Downloads an explicitly supplied official PDF into memory for inspection.
 * Redirects are disabled; no files or database records are written.
 */
export async function collectOfficialPdf(url, {
  fetchImpl = globalThis.fetch,
  maxBytes = DEFAULT_MAX_BYTES,
  timeoutMs = 15_000
} = {}) {
  if (typeof fetchImpl !== 'function') throw new TypeError('A fetch implementation is required.');
  let parsed;
  try { parsed = new URL(url); } catch { throw new TypeError('Invalid document URL.'); }
  if (parsed.protocol !== 'https:') throw new TypeError('Only HTTPS document URLs are accepted.');
  if (!OFFICIAL_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new TypeError('Document host is not in the official-source allowlist.');
  }

  const response = await fetchImpl(parsed, {
    method: 'GET',
    redirect: 'error',
    signal: AbortSignal.timeout(timeoutMs),
    headers: { Accept: 'application/pdf' }
  });
  if (!response.ok) throw new Error(`Official document request failed with HTTP ${response.status}.`);

  const contentLength = Number(response.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw new RangeError('Document exceeds the configured size limit.');
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  return {
    ...inspectDocumentCandidate({
      url: parsed.toString(),
      contentType: response.headers.get('content-type'),
      bytes,
      maxBytes
    }),
    bytes
  };
}
