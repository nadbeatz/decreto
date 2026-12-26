import { createHash } from 'node:crypto';

const HOST_INSTITUTIONS = new Map([
  ['diariodarepublica.gov.ao', 'Diário da República'],
  ['imprensanacional.gov.ao', 'Imprensa Nacional'],
  ['tribunalsupremo.ao', 'Tribunal Supremo'],
  ['tribunalconstitucional.ao', 'Tribunal Constitucional'],
  ['parlamento.ao', 'Assembleia Nacional'],
  ['minjusdh.gov.ao', 'Ministério da Justiça e dos Direitos Humanos']
]);

const THEME_RULES = [
  ['registo_civil', /registo civil|nascimento|casamento|óbito|óbito/i],
  ['identificacao_civil', /bilhete de identidade|identificação civil|identidade/i],
  ['justica_constitucional', /constitucional|inconstitucionalidade|acórdão/i],
  ['justica_criminal', /criminal|penal|processo penal|prisão/i],
  ['justica_administrativa', /administrativo|administração pública|função pública/i],
  ['justica_notarial', /notarial|cartório|escritura/i],
  ['justica_economica', /fiscal|tribut|orçamento|económic|econômic/i]
];

function cleanText(value, maxLength = 500) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) || null : null;
}

function normalizeUrl(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
    url.hostname = url.hostname.toLowerCase().replace(/^www\\./, '');
    url.hash = '';
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_.+|fbclid|gclid)$/i.test(key)) url.searchParams.delete(key);
    }
    return url.toString();
  } catch {
    return null;
  }
}

function inferInstitution(url, supplied) {
  const explicit = cleanText(supplied, 160);
  if (explicit) return explicit;
  if (!url) return null;
  const host = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  return HOST_INSTITUTIONS.get(host) ?? null;
}

function inferTheme(text) {
  const value = String(text ?? '').toLocaleLowerCase('pt-AO');
  return THEME_RULES.find(([, pattern]) => pattern.test(value))?.[0] ?? 'geral';
}

function hash(value) {
  return createHash('sha256').update(value).digest('hex');
}

export function createDocumentSheet(candidate = {}) {
  const officialUrl = normalizeUrl(candidate.url ?? candidate.officialUrl);
  if (!officialUrl) throw new TypeError('A valid official document URL is required.');

  const title = cleanText(candidate.title, 300) ?? 'Título por confirmar';
  const excerpt = cleanText(candidate.excerpt, 3000);
  const institution = inferInstitution(officialUrl, candidate.institution);
  const publicationDate = cleanText(candidate.publicationDate ?? candidate.publishedAt, 40);
  const actNumber = cleanText(candidate.actNumber, 80);
  const actYear = cleanText(candidate.actYear, 4)
    ?? (publicationDate && /^\d{4}/.test(publicationDate) ? publicationDate.slice(0, 4) : null);
  const identity = {
    institution: institution?.toLocaleLowerCase('pt-AO') ?? 'instituicao-por-confirmar',
    actNumber: actNumber?.toLocaleLowerCase('pt-AO') ?? title.toLocaleLowerCase('pt-AO'),
    actYear,
    publicationDate,
    officialUrl
  };
  const deduplicationKey = hash(JSON.stringify(identity));
  const legalMetadata = {
    actNumber,
    actYear,
    publicationDate,
    documentType: cleanText(candidate.documentType, 100),
    series: cleanText(candidate.series, 40),
    edition: cleanText(candidate.edition, 80),
    pages: Number.isSafeInteger(candidate.pages) && candidate.pages > 0 ? candidate.pages : null,
    relevantArticles: Array.isArray(candidate.relevantArticles)
      ? candidate.relevantArticles.map(value => cleanText(String(value), 80)).filter(Boolean).slice(0, 100)
      : [],
    entryIntoForce: cleanText(candidate.entryIntoForce, 100),
    amendments: Array.isArray(candidate.amendments)
      ? candidate.amendments.map(value => cleanText(String(value), 200)).filter(Boolean).slice(0, 100)
      : [],
    revocations: Array.isArray(candidate.revocations)
      ? candidate.revocations.map(value => cleanText(String(value), 200)).filter(Boolean).slice(0, 100)
      : []
  };
  const required = ['actNumber', 'documentType', 'publicationDate', 'series', 'edition', 'pages'];
  const missingFields = required.filter(field => legalMetadata[field] === null);

  return Object.freeze({
    id: hash(`document:${deduplicationKey}`).slice(0, 24),
    title,
    institution,
    officialUrl,
    publicationDate,
    excerpt,
    sourceType: cleanText(candidate.sourceType, 60) ?? 'unknown',
    sourceVerification: cleanText(candidate.verification, 40) ?? 'unverified',
    legalValidationStatus: 'not_validated',
    status: 'awaiting_review',
    theme: inferTheme(`${title} ${excerpt ?? ''}`),
    legalMetadata: Object.freeze(legalMetadata),
    missingFields: Object.freeze(missingFields),
    deduplicationKey,
    discoveredAt: cleanText(candidate.discoveredAt, 40) ?? new Date().toISOString()
  });
}

export function createReviewQueueItem(sheet, { priority } = {}) {
  if (!sheet?.id || !sheet?.deduplicationKey) {
    throw new TypeError('A valid documentary sheet is required.');
  }
  const selectedPriority = ['high', 'normal', 'low'].includes(priority)
    ? priority
    : (sheet.sourceType === 'official_institution' ? 'high' : 'normal');

  return Object.freeze({
    id: hash(`review:${sheet.id}`).slice(0, 24),
    documentId: sheet.id,
    title: sheet.title,
    institution: sheet.institution,
    officialUrl: sheet.officialUrl,
    theme: sheet.theme,
    priority: selectedPriority,
    status: 'pending_review',
    legalValidationStatus: 'not_validated',
    missingFields: sheet.missingFields,
    createdAt: new Date().toISOString()
  });
}

/**
 * Persistent deduplication is deliberately storage-agnostic. Production stores
 * must implement an atomic claim(key, value) operation (unique constraint/upsert).
 * This module never writes to Nhost or any other database by itself.
 */
export function createPersistentDeduplicator({ store } = {}) {
  return Object.freeze({
    async claim(sheet) {
      if (!store || typeof store.claim !== 'function') {
        throw new Error('A persistent store with an atomic claim method is required.');
      }
      if (!sheet?.deduplicationKey) {
        throw new TypeError('A documentary sheet with a deduplication key is required.');
      }
      return Boolean(await store.claim(sheet.deduplicationKey, {
        documentId: sheet.id ?? null,
        officialUrl: sheet.officialUrl ?? null,
        claimedAt: new Date().toISOString()
      }));
    }
  });
}
