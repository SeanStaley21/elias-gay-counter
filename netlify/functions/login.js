async function sign(value, secret) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(value));
  return btoa(String.fromCharCode(...new Uint8Array(sigBuf)))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }

  const credentialsConfig = process.env.BASIC_AUTH_CREDENTIALS;
  if (!credentialsConfig) {
    return { statusCode: 500, body: JSON.stringify({ ok: false, error: 'Not configured' }) };
  }

  let username, password;
  try {
    ({ username, password } = JSON.parse(event.body || '{}'));
  } catch {
    return { statusCode: 400, body: JSON.stringify({ ok: false, error: 'Invalid request' }) };
  }

  const allowed = credentialsConfig
    .split(' ')
    .filter(Boolean)
    .map(pair => pair.split(':'));

  const isValid = allowed.some(([u, p]) => u === username && p === password);
  if (!isValid) {
    return { statusCode: 401, body: JSON.stringify({ ok: false, error: 'Invalid credentials' }) };
  }

  const signature = await sign(username, credentialsConfig);
  const cookieValue = `${username}.${signature}`;
  const maxAgeSeconds = 60 * 60 * 24 * 30; // 30 days

  return {
    statusCode: 200,
    headers: {
      'Content-Type': 'application/json',
      'Set-Cookie': `elias_session=${cookieValue}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly; Secure; SameSite=Lax`
    },
    body: JSON.stringify({ ok: true })
  };
};
