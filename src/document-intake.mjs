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
