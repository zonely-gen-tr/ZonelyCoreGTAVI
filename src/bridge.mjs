import { timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';

const maxRequestBytes = 4096;
const maxReceipts = 512;
const receiptLifetimeMs = 10 * 60_000;

export class ActionError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

function validateAction(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== 3 ||
      typeof value.requestId !== 'string' || !/^[a-zA-Z0-9_-]{8,64}$/.test(value.requestId)) {
    throw new ActionError(400, 'invalid_request');
  }

  const { requestId, action, payload } = value;
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new ActionError(400, 'invalid_payload');
  }
  if (action === 'status' && Object.keys(payload).length === 0) {
    return { requestId, action, message: '' };
  }
  if (action === 'announce' && Object.keys(payload).length === 1 && typeof payload.message === 'string') {
    const message = payload.message.trim();
    if (message && message.isWellFormed() && [...message].length <= 200 && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(payload.message)) {
      return { requestId, action, message };
    }
  }
  if (action === 'status' || action === 'announce') {
    throw new ActionError(400, 'invalid_payload');
  }
  throw new ActionError(400, 'unsupported_action');
}

function reply(response, status, value) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  response.end(JSON.stringify(value));
}

async function readBody(request) {
  let total = 0;
  const chunks = [];
  await new Promise((resolve, reject) => {
    request.on('data', chunk => {
      total += chunk.length;
      if (total > maxRequestBytes) {
        reject(new ActionError(413, 'request_too_large'));
        return;
      }
      chunks.push(chunk);
    });
    request.once('error', reject);
    request.once('end', resolve);
  });

  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
  } catch {
    throw new ActionError(400, 'invalid_json');
  }
}

export function validateToken(token) {
  if (typeof token !== 'string' || !/^[a-zA-Z0-9_-]{32,128}$/.test(token)) {
    throw new Error('The bridge token must be 32–128 URL-safe characters.');
  }
  return token;
}

export function previewPort(value = '27841') {
  if (!/^\d{1,5}$/.test(value) || Number(value) < 1 || Number(value) > 65535) {
    throw new Error('The bridge port must be between 1 and 65535.');
  }
  return Number(value);
}

export function createBridge({ token, adapter, mode }) {
  const authorization = Buffer.from('Bearer ' + validateToken(token));
  const receipts = new Map();

  function announceOnce({ requestId, message }) {
    const now = Date.now();
    for (const [id, receipt] of receipts) {
      if (receipt.expires <= now) receipts.delete(id);
    }
    const previous = receipts.get(requestId);
    if (previous) {
      if (previous.message !== message) throw new ActionError(409, 'request_id_conflict');
      return previous.value;
    }
    if (receipts.size >= maxReceipts) throw new ActionError(429, 'receipt_limit');
    const receipt = { message, value: null, expires: Infinity };
    receipt.value = Promise.resolve().then(() => adapter.announce(message)).finally(() => {
      receipt.expires = Date.now() + receiptLifetimeMs;
    });
    receipts.set(requestId, receipt);
    return receipt.value;
  }

  return createServer({ requestTimeout: 10_000, headersTimeout: 5_000 }, async (request, response) => {
    if (request.url !== '/v1/actions') {
      reply(response, 404, { error: 'not_found' });
      return;
    }
    if (request.method !== 'POST') {
      response.setHeader('Allow', 'POST');
      reply(response, 405, { error: 'method_not_allowed' });
      return;
    }
    const supplied = Buffer.from(request.headers.authorization ?? '');
    if (supplied.length !== authorization.length || !timingSafeEqual(supplied, authorization)) {
      reply(response, 401, { error: 'unauthorized' });
      return;
    }
    if (request.headers['content-type']?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
      reply(response, 415, { error: 'json_required' });
      return;
    }
    try {
      const action = validateAction(await readBody(request));
      const result = await (action.action === 'status' ? adapter.status() : announceOnce(action));
      reply(response, 200, {
        requestId: action.requestId,
        action: action.action,
        mode,
        result,
      });
    } catch (error) {
      if (!response.destroyed) {
        reply(response, error instanceof ActionError ? error.status : 500, {
          error: error instanceof ActionError ? error.code : 'internal_error',
        });
      }
    }
  });
}

export function createPreviewBridge({ token, simulator }) {
  return createBridge({ token, adapter: simulator, mode: 'simulation' });
}
