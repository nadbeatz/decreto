import test from 'node:test';
import assert from 'node:assert/strict';
import { extractGroqTextDelta } from '../src/groq-stream.mjs';

test('extracts text from a Groq streaming delta', () => {
  const data = JSON.stringify({
    choices: [{ delta: { content: 'Resposta jurídica.' } }]
  });
  assert.equal(extractGroqTextDelta(data), 'Resposta jurídica.');
});

test('ignores the Groq stream completion marker', () => {
  assert.equal(extractGroqTextDelta('[DONE]'), null);
});

test('ignores usage events and empty deltas', () => {
  assert.equal(extractGroqTextDelta(JSON.stringify({ choices: [] })), null);
  assert.equal(extractGroqTextDelta(JSON.stringify({
    choices: [{ delta: { role: 'assistant' } }]
  })), null);
});

test('ignores malformed stream data safely', () => {
  assert.equal(extractGroqTextDelta('not-json'), null);
});
