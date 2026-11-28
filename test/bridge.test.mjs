import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import { after, before, test } from 'node:test';
import { createPreviewBridge, previewPort } from '../src/bridge.mjs';
import { createSimulator } from '../src/simulator.mjs';

const token = randomBytes(24).toString('base64url');
const simulator = createSimulator();
const bridge = createPreviewBridge({ token, simulator });
let origin;

before(async () => {
  bridge.listen(0, '127.0.0.1');
  await once(bridge, 'listening');
  origin = 'http://127.0.0.1:' + bridge.address().port;
});

after(() => new Promise((resolve, reject) => bridge.close(error => error ? reject(error) : resolve())));

async function post(input, bearer = token, contentType = 'application/json') {
  const response = await fetch(origin + '/v1/actions', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + bearer, 'Content-Type': contentType },
    body: typeof input === 'string' ? input : JSON.stringify(input),
  });
  return { status: response.status, body: await response.json() };
}

test('validates local settings', () => {
  assert.throws(() => createPreviewBridge({ token: 'example', simulator }));
  assert.throws(() => previewPort('0'));
  assert.throws(() => previewPort('65536'));
  assert.equal(previewPort(), 27841);
});

test('authenticates before dispatch and labels status as a simulation', async () => {
  const request = { requestId: 'status-0001', action: 'status', payload: {} };
  assert.deepEqual(await post(request, 'wrong'), { status: 401, body: { error: 'unauthorized' } });
  assert.deepEqual(await post(request), {
    status: 200,
    body: {
      requestId: 'status-0001', action: 'status', mode: 'simulation',
      result: { platform: 'gtavi', connectedToGame: false, announcements: 0, lastAnnouncement: null },
    },
  });
});

test('deduplicates concurrent announcements and rejects reuse with other text', async () => {
  const request = { requestId: 'announce-001', action: 'announce', payload: { message: 'City Hall café opening' } };
  const [first, duplicate] = await Promise.all([post(request), post(request)]);
  assert.equal(first.status, 200);
  assert.deepEqual(duplicate, first);
  const conflict = await post({ ...request, payload: { message: 'New message' } });
  assert.deepEqual(conflict, { status: 409, body: { error: 'request_id_conflict' } });
  const status = await post({ requestId: 'status-0002', action: 'status', payload: {} });
  assert.equal(status.body.result.announcements, 1);
  assert.equal(status.body.result.lastAnnouncement, 'City Hall café opening');
});

test('rejects unsupported actions, oversized or invalid JSON and extra fields', async () => {
  const base = { requestId: 'reject-0001', action: 'announce' };
  const invalid = [
    [ { ...base, action: 'execute', payload: {} }, 400, 'unsupported_action' ],
    [ { ...base, payload: { message: 'First line\nsecond line' } }, 400, 'invalid_payload' ],
    [ { ...base, payload: { message: 'a'.repeat(201) } }, 400, 'invalid_payload' ],
    [ { ...base, payload: { message: 'Test', server: 'other' } }, 400, 'invalid_payload' ],
    [ { ...base, payload: { message: 'Test' }, target: 'other' }, 400, 'invalid_request' ],
    [ '{', 400, 'invalid_json' ],
    [ ' '.repeat(4097), 413, 'request_too_large' ],
  ];
  for (const [body, status, error] of invalid) {
    assert.deepEqual(await post(body), { status, body: { error } });
  }
  assert.deepEqual(await post({ ...base, payload: {} }, token, 'text/plain'),
    { status: 415, body: { error: 'json_required' } });
  assert.equal((await fetch(origin + '/v1/actions')).status, 405);
  assert.equal((await fetch(origin + '/unknown')).status, 404);
  assert.equal(simulator.status().announcements, 1);
});
