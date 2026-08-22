const { getStore } = require('@netlify/blobs');

const STORE_NAME = 'elias-counter';
const KEY = 'state';

function defaultState() {
  return { count: 0, reasons: [] };
}

async function readState(store) {
  const state = await store.get(KEY, { type: 'json' });
  return state && typeof state.count === 'number' ? state : defaultState();
}

// Netlify normally auto-injects the site/token context for Blobs, but that
// doesn't reach every deploy — fall back to explicit config via env vars
// (BLOBS_SITE_ID / BLOBS_TOKEN) when the automatic path isn't available.
function getConfiguredStore() {
  const siteID = process.env.BLOBS_SITE_ID;
  const token = process.env.BLOBS_TOKEN;
  if (siteID && token) {
    return getStore({ name: STORE_NAME, siteID, token });
  }
  return getStore(STORE_NAME);
}

exports.handler = async (event) => {
  const store = getConfiguredStore();

  if (event.httpMethod === 'GET') {
    const state = await readState(store);
    return { statusCode: 200, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(state) };
  }

  if (event.httpMethod === 'POST') {
    let body;
    try {
      body = JSON.parse(event.body || '{}');
    } catch {
      return { statusCode: 400, body: 'Invalid JSON' };
    }

    const { action, reason } = body;
    if (action !== 'increment' && action !== 'decrement') {
      return { statusCode: 400, body: 'Invalid action' };
    }

    const state = await readState(store);

    if (action === 'increment') {
      state.count += 1;
      state.reasons.push({
        n: state.count,
        reason: typeof reason === 'string' ? reason.slice(0, 140) : '',
        date: new Date().toISOString()
      });
    } else if (state.count > 0) {
      state.count -= 1;
      state.reasons = state.reasons.filter((r) => r.n <= state.count);
    }

    await store.setJSON(KEY, state);

    return { statusCode: 200, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(state) };
  }

  return { statusCode: 405, body: 'Method Not Allowed' };
};
