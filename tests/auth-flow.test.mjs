import test from 'node:test';
import assert from 'node:assert/strict';
import { OAUTH_REDIRECT_URL, getOAuthRedirectUrl, getPublicRuntimeConfig, readOAuthCallback, takePKCEVerifier } from '../src/auth-flow.mjs';

test('returns the configured OAuth redirect URL from public runtime config', () => {
  assert.deepEqual(
    getPublicRuntimeConfig({ NHOST_OAUTH_REDIRECT_URL: 'https://decreto.ao/' }),
    { oauthRedirectUrl: 'https://decreto.ao/' }
  );
});

test('uses the canonical production URL by default', () => {
  assert.equal(OAUTH_REDIRECT_URL, 'https://decreto-pi.vercel.app/');
});

test('accepts an explicit HTTPS production redirect URL', () => {
  assert.equal(
    getOAuthRedirectUrl({ NHOST_OAUTH_REDIRECT_URL: 'https://decreto.ao/' }),
    'https://decreto.ao/'
  );
});

test('allows localhost HTTP only for local development', () => {
  assert.equal(
    getOAuthRedirectUrl({ NHOST_OAUTH_REDIRECT_URL: 'http://localhost:3000/' }),
    'http://localhost:3000/'
  );
});

test('rejects non-HTTPS redirect URLs', () => {
  assert.throws(
    () => getOAuthRedirectUrl({ NHOST_OAUTH_REDIRECT_URL: 'http://decreto.ao/' }),
    /HTTPS/
  );
});

test('rejects redirect URLs with credentials, query strings or fragments', () => {
  for (const value of [
    'https://user:pass@decreto.ao/',
    'https://decreto.ao/?next=/admin',
    'https://decreto.ao/#callback'
  ]) {
    assert.throws(
      () => getOAuthRedirectUrl({ NHOST_OAUTH_REDIRECT_URL: value }),
      /must not contain/
    );
  }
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
