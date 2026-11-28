import { dirname, resolve } from 'node:path';
import { createBridge, previewPort, validateToken } from './bridge.mjs';
import { startStandaloneServer } from './standalone.mjs';

let adapter;
try {
  const [executable, ...args] = process.argv.slice(2);
  if (!executable) throw new Error('Usage: npm start -- /path/to/server [server arguments]');
  const token = validateToken(process.env.ZONELY_BRIDGE_TOKEN ?? process.env.ZONELY_PREVIEW_TOKEN);
  const port = previewPort(process.env.ZONELY_BRIDGE_PORT ?? process.env.ZONELY_PREVIEW_PORT);
  const server = resolve(executable);
  adapter = startStandaloneServer({
    executable: server,
    args,
    directory: process.env.ZONELY_SERVER_DIRECTORY ?? dirname(server),
    notice: line => console.log(line),
  });

  const bridge = createBridge({ token, adapter, mode: 'dedicated-server' });
  bridge.once('error', error => {
    adapter.close();
    console.error(error.message);
    process.exitCode = 1;
  });
  const close = () => {
    adapter.close();
    bridge.close();
  };
  process.once('SIGINT', close);
  process.once('SIGTERM', close);
  bridge.listen(port, '127.0.0.1', () => {
    console.log('Zonely command bridge listening on 127.0.0.1:' + port);
  });
} catch (error) {
  adapter?.close();
  console.error(error.message);
  process.exitCode = 1;
}
