import test from 'node:test';
import assert from 'node:assert/strict';
import { createMcpHttpHandler } from '../src/mcp-http.mjs';

function response() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    end(body) { this.body = body; return this; }
  };
}

test('MCP endpoint requires bearer authentication before handling protocol messages', async () => {
  const handler = createMcpHttpHandler({ token: 'a'.repeat(32), createServer: () => { throw new Error('must not create server'); } });
  const res = response();
  await handler({ method: 'POST', headers: {}, body: {} }, res);
  assert.equal(res.statusCode, 401);
});

test('MCP endpoint rejects methods outside POST and GET', async () => {
  const handler = createMcpHttpHandler({ token: 'a'.repeat(32), createServer: () => ({}) });
  const res = response();
  await handler({ method: 'DELETE', headers: { authorization: `Bearer ${'a'.repeat(32)}` } }, res);
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers.Allow, 'GET, POST');
});

test('MCP endpoint reports unavailable when no strong token is configured', async () => {
  const handler = createMcpHttpHandler({ token: 'short' });
  const res = response();
  await handler({ method: 'POST', headers: {} }, res);
  assert.equal(res.statusCode, 503);
});
