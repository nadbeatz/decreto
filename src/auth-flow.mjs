const DEFAULT_OAUTH_REDIRECT_URL = 'https://decreto-pi.vercel.app/';

/**
 * Resolve an OAuth callback URL from deployment configuration.
 * Only HTTPS URLs are accepted in production; localhost is allowed for local development.
 */
export function getOAuthRedirectUrl(env = {}) {
  const candidate = String(env.NHOST_OAUTH_REDIRECT_URL ?? '').trim() || DEFAULT_OAUTH_REDIRECT_URL;
  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new TypeError('NHOST_OAUTH_REDIRECT_URL must be a valid absolute URL');
  }
  const local = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  if (parsed.protocol !== 'https:' && !(local && parsed.protocol === 'http:')) {
    throw new TypeError('OAuth redirect URL must use HTTPS');
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new TypeError('OAuth redirect URL must not contain credentials, query parameters or fragments');
  }
  return parsed.toString();
}

export function getPublicRuntimeConfig(env = {}) {
  return { oauthRedirectUrl: getOAuthRedirectUrl(env) };
}

// Safe fallback for rendering before the public runtime config has loaded.
export const OAUTH_REDIRECT_URL = getOAuthRedirectUrl();

export function readOAuthCallback(search) {
  const params = new URLSearchParams(search);
  return {
    code: params.get('code'),
    error: params.get('error')
  };
}

export function takePKCEVerifier(storage) {
  const verifier = storage.getItem('nhost_pkce_verifier');
  if (verifier) storage.removeItem('nhost_pkce_verifier');
  return verifier;
}
