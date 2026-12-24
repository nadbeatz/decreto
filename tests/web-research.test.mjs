import test from 'node:test';
import assert from 'node:assert/strict';
import { searchWebSources } from '../src/web-research.mjs';
test('rejects blank queries', async () => assert.rejects(searchWebSources(' ', { apiKey: 'x' }), /query/));
test('reports missing web-search configuration', async () => assert.rejects(searchWebSources('contract', { apiKey: '' }), e => e.code === 'WEB_SEARCH_NOT_CONFIGURED' && e.statusCode === 503));
test('normalizes safe results and marks them unverified', async () => {
 let request;
 const rows = await searchWebSources('contract', { apiKey: 'x', jurisdiction: 'AO', fetchImpl: async (url, options) => { request = {url, options}; return {ok:true, json:async()=>({results:[{title:'Official source',url:'https://example.gov.ao/a',content:'Text',score:0.8},{url:'javascript:alert(1)'}]})}; } });
 assert.equal(request.url, 'https://api.tavily.com/search');
 assert.equal(rows.length, 1);
 assert.equal(rows[0].verification, 'unverified');
 assert.match(request.options.body, /jurisdiction: AO/);
});
test('drops malformed URL values instead of exposing snippets as links', async () => {
 const rows = await searchWebSources('law', { apiKey: 'x', fetchImpl: async () => ({ ok: true, json: async () => ({ results: [
  { title: 'Bad text URL', url: 'Diário da República - publicação oficial', content: 'snippet' },
  { title: 'Protocol-relative URL', url: '//diario.gov.ao/lei', content: 'snippet' },
  { title: 'Missing host', url: 'https://', content: 'snippet' },
  { title: 'Credential URL', url: 'https://user:pass@diario.gov.ao/lei', content: 'snippet' },
  { title: 'Valid official URL', url: 'https://diario.gov.ao/lei', content: 'snippet' }
 ] }) }) });
 assert.deepEqual(rows.map(row => row.url), ['https://diario.gov.ao/lei']);
});
test('maps provider rate limiting to 503', async () => assert.rejects(searchWebSources('law', {apiKey:'x',fetchImpl:async()=>({ok:false,status:429})}), e=>e.statusCode===503));
test('ranks Angolan government-domain results ahead of general media without validating them', async () => {
 const rows = await searchWebSources('Lei do Registo Civil', { apiKey: 'x', fetchImpl: async () => ({ ok: true, json: async () => ({ results: [
  { title: 'News article', url: 'https://expansao.co.ao/noticia', content: 'News', score: 0.99 },
  { title: 'Government portal', url: 'https://portal.gov.ao/lei', content: 'Public information', score: 0.4 },
  { title: 'Another article', url: 'https://example.com/lei', content: 'Article', score: 0.8 }
 ] }) }) });
 assert.equal(rows[0].title, 'Government portal');
 assert.equal(rows[0].sourceType, 'government_domain');
 assert.equal(rows[0].verification, 'unverified');
 assert.equal(rows[1].sourceType, 'secondary');
});
test('runs an official-source fallback when general search returns only secondary sources', async () => {
 const requests = [];
 const rows = await searchWebSources('Lei do Registo Civil', { apiKey: 'x', fetchImpl: async (_url, options) => {
  const body = JSON.parse(options.body);
  requests.push(body.query);
  const official = body.query.includes('site:diariodarepublica.gov.ao');
  return { ok: true, json: async () => ({ results: official
   ? [{ title: 'Diário da República', url: 'https://diariodarepublica.gov.ao/dr/lei', content: 'Diploma oficial', score: 0.5 }]
   : [{ title: 'Expansão', url: 'https://expansao.co.ao/lei', content: 'Notícia', score: 0.99 }]
  }) };
 }});
 assert.equal(requests.length, 2);
 assert.match(requests[1], /site:diariodarepublica.gov.ao/);
 assert.equal(rows[0].sourceType, 'government_domain');
 assert.equal(rows[0].verification, 'unverified');
 assert.equal(rows.length, 2);
});
