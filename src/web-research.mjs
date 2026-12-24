const TAVILY_ENDPOINT = 'https://api.tavily.com/search';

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

function classifySource(url) {
  const hostname = new URL(url).hostname.toLowerCase().replace(/\\.$/, '');
  // A government-domain match is a discovery hint, never proof of legal authenticity.
  if (hostname === 'gov.ao' || hostname.endsWith('.gov.ao')) {
    return { sourceType: 'government_domain', authorityPriority: 0 };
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
    const response = await fetchImpl(TAVILY_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal, body: JSON.stringify({ api_key: apiKey.trim(), query: `${q} (jurisdiction: ${jurisdiction})`, search_depth: 'advanced', topic: 'general', max_results: Math.min(10, Math.max(1, maxResults)), include_answer: false, include_raw_content: false }) });
    if (!response.ok) { const error = new Error(`Web search provider returned HTTP ${response.status}`); error.statusCode = response.status === 429 ? 503 : 502; throw error; }
    const payload = await response.json();
    return (Array.isArray(payload.results) ? payload.results : [])
      .map(item => {
        const url = normalizeSourceUrl(item?.url);
        if (!url) return null;
        return {
          title: String(item.title ?? '').slice(0, 300),
          url,
          excerpt: String(item.content ?? '').slice(0, 3000),
          publishedAt: item.published_date ?? null,
          score: Number.isFinite(item.score) ? item.score : null,
          ...classifySource(url),
          verification: 'unverified'
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.authorityPriority - b.authorityPriority || (b.score ?? 0) - (a.score ?? 0))
      .slice(0, Math.min(10, Math.max(1, maxResults)))
      .map(({ authorityPriority, ...source }) => source);
  } catch (error) {
    if (error.name === 'AbortError') { const timeoutError = new Error('Web search timeout'); timeoutError.statusCode = 504; throw timeoutError; }
    throw error;
  } finally { clearTimeout(timeout); }
}
