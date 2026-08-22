exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }

  const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
  if (!webhookUrl) {
    return { statusCode: 500, body: 'Webhook not configured' };
  }

  let content;
  try {
    ({ content } = JSON.parse(event.body || '{}'));
  } catch {
    return { statusCode: 400, body: 'Invalid JSON' };
  }

  if (typeof content !== 'string' || !content.trim()) {
    return { statusCode: 400, body: 'Missing content' };
  }

  let res;
  try {
    res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content })
    });
  } catch (err) {
    console.error('Failed to reach Discord webhook:', err);
    return { statusCode: 502, body: JSON.stringify({ error: 'Failed to reach Discord', message: String(err && err.message || err) }) };
  }

  if (!res.ok) {
    const discordBody = await res.text().catch(() => '');
    console.error('Discord webhook rejected the message:', res.status, discordBody);
    return { statusCode: 502, body: JSON.stringify({ error: 'Discord rejected the message', discordStatus: res.status, discordBody }) };
  }

  return { statusCode: 204, body: '' };
};
