import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startStandaloneServer } from '../src/standalone.mjs';

const fixture = [
  "const input = require('node:readline').createInterface({input: process.stdin});",
  "input.on('line', line => {",
  "  const [command, id, data, extra] = line.split(' ');",
  "  if (extra || !/^[a-f0-9]{32}$/.test(id) || process.env.ZONELY_BRIDGE_TOKEN) process.exit(1);",
  "  if (command === 'zonely_status' && !data) console.log('[resource] ZONELY_ACK ' + id + ' status 2');",
  "  if (command === 'zonely_announce' && /^[a-f0-9]+$/.test(data)) {",
  "    const message = Buffer.from(data, 'hex').toString('utf8');",
  "    if (message !== 'Café; announce') process.exit(1);",
  "    console.log('[resource] ZONELY_ACK ' + id + ' announce 2');",
  "  }",
  "});",
].join('\n');

test('console adapter correlates acknowledgments and encodes announcement text', async () => {
  const adapter = startStandaloneServer({ executable: process.execPath, args: ['-e', fixture], directory: process.cwd() });
  try {
    assert.deepEqual(await adapter.status(), { players: 2 });
    assert.deepEqual(await adapter.announce('Café; announce'), { players: 2, message: 'Café; announce' });
  } finally {
    adapter.close();
  }
  await assert.rejects(adapter.status(), { status: 503 });
});
