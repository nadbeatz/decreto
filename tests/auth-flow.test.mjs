import test from 'node:test';
import assert from 'node:assert/strict';
import { OAUTH_REDIRECT_URL, readOAuthCallback, takePKCEVerifier } from '../src/auth-flow.mjs';

test('uses the canonical production URL for Nhost OAuth redirects', () => {
  assert.equal(OAUTH_REDIRECT_URL, 'https://decreto-pi.vercel.app/');
});

test('reads the authorization code from the Nhost redirect', () => {
  assert.deepEqual(readOAuthCallback('?code=sample-code'), {
    code: 'sample-code',
    error: null
  });
});

test('returns OAuth errors without treating them as successful login', () => {
  assert.deepEqual(readOAuthCallback('?error=access_denied'), {
    code: null,
    error: 'access_denied'
  });
});

test('consumes the PKCE verifier once and removes it from storage', () => {
  const values = new Map([['nhost_pkce_verifier', 'test-verifier']]);
  const storage = {
    getItem: key => values.get(key) ?? null,
    removeItem: key => values.delete(key)
  };
  assert.equal(takePKCEVerifier(storage), 'test-verifier');
  assert.equal(takePKCEVerifier(storage), null);
});
