export const OAUTH_REDIRECT_URL = 'https://decreto-pi.vercel.app/';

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
