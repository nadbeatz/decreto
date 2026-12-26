const TAVILY_ENDPOINT = 'https://api.tavily.com/search';
const OFFICIAL_ANGOLA_SITES = [
  'site:diariodarepublica.gov.ao',
  'site:imprensanacional.gov.ao',
  'site:tribunalsupremo.ao',
  'site:tribunalconstitucional.ao',
  'site:parlamento.ao',
  'site:minjusdh.gov.ao'
];
const OFFICIAL_INSTITUTION_HOSTS = new Set([
  'diariodarepublica.gov.ao',
  'imprensanacional.gov.ao',
  'tribunalsupremo.ao',
  'tribunalconstitucional.ao',
  'parlamento.ao',
  'minjusdh.gov.ao'
]);
const MIN_RELEVANCE_SCORE = 0.28;
const STOP_WORDS = new Set(['a', 'as', 'o', 'os', 'um', 'uma', 'de', 'do', 'da', 'dos', 'das', 'e', 'em', 'no', 'na', 'nos', 'nas', 'para', 'por', 'com', 'ao', 'aos', 'que']);

function normalizeSourceUrl(value) {
  if (typeof value !== 'string' || !value.startsWith('http://') && !value.startsWith('https://')) return null;
  try {
    const parsed = new URL(value);
    if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname || parsed.username || parsed.password) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function tokenize(value) {
  return String(value ?? '').normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase()
    .split(/[^a-z0-9]+/).filter(token => token.length > 1 && !STOP_WORDS.has(token));
}

function calculateRelevance(query, title, excerpt) {
  const terms = [...new Set(tokenize(query))];
  if (!terms.length) return 1;
  const titleTerms = new Set(tokenize(title));
  const excerptTerms = new Set(tokenize(excerpt));
  const titleCoverage = terms.filter(term => titleTerms.has(term)).length / terms.length;
  const excerptCoverage = terms.filter(term => excerptTerms.has(term)).length / terms.length;
  return Math.round((titleCoverage * 0.7 + excerptCoverage * 0.3) * 100) / 100;
}

function matchesQueryAnchors(query, title, url) {
  const anchors = [...new Set(tokenize(query))].filter(term => term.length >= 6);
  if (!anchors.length) return true;
  // Distinctive legal subject terms must identify the document itself (title/path),
  // not merely appear as incidental references in its body text.
  const documentIdentityTerms = new Set([...tokenize(title), ...tokenize(decodeURIComponent(new URL(url).pathname))]);
  return anchors.every(term => documentIdentityTerms.has(term));
}

function classifySource(url) {
  const hostname = new URL(url).hostname.toLowerCase().replace(/\\.$/, '');
  if (hostname === 'gov.ao' || hostname.endsWith('.gov.ao')) {
    return { sourceType: 'government_domain', authorityPriority: 0 };
  }
  if ([...OFFICIAL_INSTITUTION_HOSTS].some(host => hostname === host || hostname.endsWith('.' + host))) {
    return { sourceType: 'official_institution', authorityPriority: 0 };
  }
  return { sourceType: 'secondary', authorityPriority: 1 };
}

export async function searchWebSources(query, { apiKey = process.env.TAVILY_API_KEY, fetchImpl = fetch, maxResults = 8, timeoutMs = 12000, jurisdiction = 'AO' } = {}) {
  const q = String(query ?? '').trim();
  if (!q) throw new TypeError('query must not be blank');
  if (!apiKey?.trim()) { const error = new Error('Missing TAVILY_API_KEY'); error.code = 'WEB_SEARCH_NOT_CONFIGURED'; error.statusCode = 503; throw error; }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const runSearch = async searchQuery => {
      const response = await fetchImpl(TAVILY_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          api_key: apiKey.trim(),
          query: searchQuery,
          search_depth: 'advanced',
          topic: 'general',
          max_results: Math.min(10, Math.max(1, maxResults)),
          include_answer: false,
          include_raw_content: false
        })
      });
      if (!response.ok) {
        const error = new Error(`Web search provider returned HTTP ${response.status}`);
        error.statusCode = response.status === 429 ? 503 : 502;
        throw error;
      }
      const payload = await response.json();
      return Array.isArray(payload.results) ? payload.results : [];
    };

    const generalResults = await runSearch(`${q} (jurisdiction: ${jurisdiction})`);
    let rawResults = generalResults;
    const hasOfficialResult = generalResults.some(item => {
      const url = normalizeSourceUrl(item?.url);
      if (!url) return false;
      const title = String(item.title ?? '');
      const excerpt = String(item.content ?? '');
      const relevance = calculateRelevance(q, title, excerpt);
      return classifySource(url).authorityPriority === 0 && relevance >= MIN_RELEVANCE_SCORE && matchesQueryAnchors(q, title, url);
    });

    if (!hasOfficialResult && jurisdiction === 'AO') {
      const officialBatches = await Promise.all(OFFICIAL_ANGOLA_SITES.map(site => runSearch(`${q} Angola ${site}`)));
      rawResults = [...generalResults, ...officialBatches.flat()];
    }

    const unique = new Map();
    for (const item of rawResults) {
      const url = normalizeSourceUrl(item?.url);
      if (!url || unique.has(url)) continue;
      const title = String(item.title ?? '').slice(0, 300);
      const excerpt = String(item.content ?? '').slice(0, 3000);
      const relevanceScore = calculateRelevance(q, title, excerpt);
      if (relevanceScore < MIN_RELEVANCE_SCORE || !matchesQueryAnchors(q, title, url)) continue;
      unique.set(url, {
        title,
        url,
        excerpt,
        publishedAt: item.published_date ?? null,
        score: Number.isFinite(item.score) ? item.score : null,
        relevanceScore,
        relevance: relevanceScore >= 0.65 ? 'high' : 'medium',
        ...classifySource(url),
        verification: 'unverified'
      });
    }

    const ranked = [...unique.values()];
    const officialRanked = ranked.filter(source => source.authorityPriority === 0);
    const preferred = officialRanked.length ? officialRanked : ranked;
    return preferred
      .sort((a, b) => a.authorityPriority - b.authorityPriority || b.relevanceScore - a.relevanceScore || (b.score ?? 0) - (a.score ?? 0))
      .slice(0, Math.min(10, Math.max(1, maxResults)))
      .map(({ authorityPriority, ...source }) => source);
  } catch (error) {
    if (error.name === 'AbortError') { const timeoutError = new Error('Web search timeout'); timeoutError.statusCode = 504; throw timeoutError; }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
