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
test('maps provider rate limiting to 503', async () => assert.rejects(searchWebSources('law', {apiKey:'x',fetchImpl:async()=>({ok:false,status:429})}), e=>e.statusCode===503));
