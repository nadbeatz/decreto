import test from 'node:test';
import assert from 'node:assert/strict';
import { searchWebSources } from '../src/web-research.mjs';
test('rejects blank queries', async () => assert.rejects(searchWebSources(' ', { apiKey: 'x' }), /query/));
test('reports missing web-search configuration', async () => assert.rejects(searchWebSources('contract', { apiKey: '' }), e => e.code === 'WEB_SEARCH_NOT_CONFIGURED' && e.statusCode === 503));
test('normalizes safe results and marks them unverified', async () => {
 let request;
 const rows = await searchWebSources('Official source', { apiKey: 'x', jurisdiction: 'AO', fetchImpl: async (url, options) => { request = {url, options}; return {ok:true, json:async()=>({results:[{title:'Official source',url:'https://example.gov.ao/a',content:'Text',score:0.8},{url:'javascript:alert(1)'}]})}; } });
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
  { title: 'Law on civil registration', url: 'https://diario.gov.ao/lei', content: 'Official law concerning civil registration', score: 0.8 }
 ] }) }) });
 assert.deepEqual(rows.map(row => row.url), ['https://diario.gov.ao/lei']);
});
test('maps provider rate limiting to 503', async () => assert.rejects(searchWebSources('law', {apiKey:'x',fetchImpl:async()=>({ok:false,status:429})}), e=>e.statusCode===503));
test('ranks relevant government sources ahead of relevant secondary sources', async () => {
 const rows = await searchWebSources('Lei do Registo Civil', { apiKey: 'x', fetchImpl: async () => ({ ok: true, json: async () => ({ results: [
  { title: 'Lei do Registo Civil - análise', url: 'https://expansao.co.ao/noticia', content: 'Análise da Lei do Registo Civil', score: 0.99 },
  { title: 'Lei do Registo Civil', url: 'https://portal.gov.ao/lei', content: 'Diploma sobre registo civil e nascimento', score: 0.4 },
  { title: 'Código Penal e Processo Penal', url: 'https://tribunalsupremo.ao/codigo-penal.pdf', content: 'Normas penais sem relação com registo civil', score: 0.95 }
 ] }) }) });
 assert.equal(rows.length, 1);
 assert.equal(rows[0].title, 'Lei do Registo Civil');
 assert.equal(rows[0].sourceType, 'government_domain');
 assert.equal(rows[0].verification, 'unverified');
});
test('runs an official-source fallback when general search returns only secondary sources', async () => {
 const requests = [];
 const rows = await searchWebSources('Lei do Registo Civil', { apiKey: 'x', fetchImpl: async (_url, options) => {
  const body = JSON.parse(options.body);
  requests.push(body.query);
  const official = body.query.includes('site:diariodarepublica.gov.ao');
  return { ok: true, json: async () => ({ results: official
   ? [{ title: 'Lei do Registo Civil', url: 'https://diariodarepublica.gov.ao/dr/lei', content: 'Diploma que regula o registo civil', score: 0.5 }]
   : [{ title: 'Lei do Registo Civil - notícia', url: 'https://expansao.co.ao/lei', content: 'Notícia sobre a Lei do Registo Civil', score: 0.99 }]
  }) };
 }});
 assert.equal(requests.length, 7);
 assert.match(requests[1], /site:diariodarepublica.gov.ao/);
 assert.equal(rows[0].sourceType, 'government_domain');
 assert.equal(rows[0].verification, 'unverified');
 assert.equal(rows.length, 1);
});
test('filters an official but topically unrelated penal-code PDF from a civil-registry search', async () => {
 const rows = await searchWebSources('Lei do Registo Civil', { apiKey: 'x', fetchImpl: async () => ({ ok: true, json: async () => ({ results: [
  { title: 'ÓRGÃO OFICIAL DA REPÚBLICA DE ANGOLA', url: 'https://tribunalsupremo.ao/codigo-penal.pdf', content: '11 de Maio, artigos sobre crimes e penas. Registo de nascimento inexistente e registo civil.', score: 0.99 },
  { title: 'Lei do Registo Civil', url: 'https://diariodarepublica.gov.ao/lei-registo-civil.pdf', content: 'Diploma legal que aprova o regime do registo civil.', score: 0.5 }
 ] }) }) });
 assert.equal(rows.length, 1);
 assert.match(rows[0].title, /Registo Civil/);
 assert.equal(rows[0].sourceType, 'government_domain');
});
test('rejects incidental query mentions when the document title and URL identify another law', async () => {
 const rows = await searchWebSources('Lei do Registo Civil', { apiKey: 'x', fetchImpl: async () => ({ ok: true, json: async () => ({ results: [
  { title: 'ÓRGÃO OFICIAL DA REPÚBLICA DE ANGOLA', url: 'https://tribunalsupremo.ao/2026/06/codigo-penal-processo-penal.pdf', content: 'Código Penal. Registo de nascimento inexistente e registo civil são mencionados incidentalmente.', score: 0.99 },
  { title: 'Lei do Registo Civil', url: 'https://diariodarepublica.gov.ao/lei-registo-civil.pdf', content: 'Diploma legal que aprova o regime do registo civil.', score: 0.5 }
 ] }) }) });
 assert.equal(rows.length, 1);
 assert.match(rows[0].title, /Registo Civil/);
});

test('returns official legal sources without secondary commentary when an official match exists', async () => {
 const rows = await searchWebSources('Lei do Registo Civil', { apiKey: 'x', fetchImpl: async (_url, options) => {
  const query = JSON.parse(options.body).query;
  return { ok: true, json: async () => ({ results: query.includes('site:diariodarepublica.gov.ao')
   ? [{ title: 'Lei do Registo Civil', url: 'https://diariodarepublica.gov.ao/dr/i-serie/lei-registo-civil.pdf', content: 'Diploma oficial sobre registo civil.', score: 0.6 }]
   : query.includes('jurisdiction')
    ? [{ title: 'Angola: Código do Registo Civil', url: 'https://citizenshiprightafrica.org/angola-codigo-registo-civil', content: 'Análise secundária do diploma.', score: 0.99 }]
    : []
  }) };
 }});
 assert.equal(rows.length, 1);
 assert.equal(rows[0].sourceType, 'government_domain');
 assert.match(rows[0].url, /diariodarepublica\.gov\.ao/);
});


test('covers all six official publication and justice institutions in the fallback search', async () => {
 const requests = [];
 await searchWebSources('acórdão judicial', { apiKey: 'x', fetchImpl: async (_url, options) => {
  requests.push(JSON.parse(options.body).query);
  return { ok: true, json: async () => ({ results: [{ title: 'Notícia geral', url: 'https://example.com/noticia', content: 'acórdão judicial Angola', score: 0.9 }] }) };
 }});
 assert.equal(requests.length, 7);
 for (const host of [
  'diariodarepublica.gov.ao',
  'imprensanacional.gov.ao',
  'tribunalsupremo.ao',
  'tribunalconstitucional.ao',
  'parlamento.ao',
  'minjusdh.gov.ao'
 ]) assert.ok(requests.some(query => query.includes(`site:${host}`)), `missing official source query for ${host}`);
});

test('classifies the Constitutional Court and National Assembly as official sources', async () => {
 const rows = await searchWebSources('Acórdão Constitucional', { apiKey: 'x', fetchImpl: async () => ({ ok: true, json: async () => ({ results: [
  { title: 'Acórdão Constitucional', url: 'https://www.tribunalconstitucional.ao/jurisprudencia/acordao', content: 'Acórdão do Tribunal Constitucional', score: 0.8 },
  { title: 'Acórdão Constitucional', url: 'https://www.parlamento.ao/documentos/acordao', content: 'Documento institucional', score: 0.7 }
 ] }) }) });
 assert.equal(rows.length, 2);
 assert.ok(rows.every(row => row.sourceType === 'official_institution'));
 assert.ok(rows.every(row => row.verification === 'unverified'));
});
