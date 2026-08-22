const COOKIE_NAME = 'elias_session';
const LOGIN_PATH = '/login.html';
const LOGIN_FN_PATH = '/.netlify/functions/login';

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return result === 0;
}

async function sign(value, secret) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(value));
  return btoa(String.fromCharCode(...new Uint8Array(sigBuf)))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  header.split(';').forEach(part => {
    const idx = part.indexOf('=');
    if (idx === -1) return;
    out[part.slice(0, idx).trim()] = part.slice(idx + 1).trim();
  });
  return out;
}

export default async (request, context) => {
  const url = new URL(request.url);

  // Let the login page and its backing function through unauthenticated.
  if (url.pathname === LOGIN_PATH || url.pathname === LOGIN_FN_PATH) {
    return context.next();
  }

  const credentialsConfig = Netlify.env.get('BASIC_AUTH_CREDENTIALS');
  if (!credentialsConfig) return context.next(); // not configured, don't lock everyone out

  const allowedUsers = new Set(
    credentialsConfig.split(' ').filter(Boolean).map(pair => pair.split(':')[0])
  );

  const cookies = parseCookies(request.headers.get('cookie'));
  const session = cookies[COOKIE_NAME];

  if (session) {
    const dotIdx = session.indexOf('.');
    if (dotIdx !== -1) {
      const username = session.slice(0, dotIdx);
      const sig = session.slice(dotIdx + 1);
      if (allowedUsers.has(username)) {
        const expected = await sign(username, credentialsConfig);
        if (timingSafeEqual(sig, expected)) {
          return context.next();
        }
      }
    }
  }

  const redirectUrl = new URL(LOGIN_PATH, url.origin);
  redirectUrl.searchParams.set('redirect', url.pathname);
  return Response.redirect(redirectUrl.toString(), 302);
};

export const config = { path: '/*' };
