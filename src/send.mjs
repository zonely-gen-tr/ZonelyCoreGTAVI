import { randomUUID } from 'node:crypto';
import { previewPort, validateToken } from './bridge.mjs';

try {
  const [action, message, ...extra] = process.argv.slice(2);
  if ((action !== 'status' && action !== 'announce') || extra.length ||
      (action === 'status' && message !== undefined) ||
      (action === 'announce' && !message)) {
    throw new Error('Usage: npm run send -- status | npm run send -- announce "Message"');
  }
  const token = validateToken(process.env.ZONELY_BRIDGE_TOKEN ?? process.env.ZONELY_PREVIEW_TOKEN);
  const port = previewPort(process.env.ZONELY_BRIDGE_PORT ?? process.env.ZONELY_PREVIEW_PORT);
  const url = new URL(process.env.ZONELY_BRIDGE_URL ?? "http://127.0.0.1:" + port);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && url.hostname === '127.0.0.1')) {
    throw new Error('ZONELY_BRIDGE_URL must use HTTPS or IPv4 loopback HTTP.');
  }
  if (url.username || url.password || url.search || url.hash || !url.pathname.endsWith('/')) {
    throw new Error('ZONELY_BRIDGE_URL must be a base URL without credentials, ending in a slash.');
  }
  const response = await fetch(new URL('v1/actions', url), {
    redirect: 'error',
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      requestId: process.env.ZONELY_BRIDGE_REQUEST_ID ?? process.env.ZONELY_PREVIEW_REQUEST_ID ?? randomUUID(),
      action,
      payload: action === 'announce' ? { message } : {},
    }),
    signal: AbortSignal.timeout(5_000),
  });
  console.log(JSON.stringify(await response.json(), null, 2));
  if (!response.ok) process.exitCode = 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
