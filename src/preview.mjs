import { createPreviewBridge, previewPort } from './bridge.mjs';
import { createSimulator } from './simulator.mjs';

try {
  const port = previewPort(process.env.ZONELY_PREVIEW_PORT);
  const bridge = createPreviewBridge({
    token: process.env.ZONELY_PREVIEW_TOKEN,
    simulator: createSimulator(),
  });
  bridge.on('error', error => {
    console.error(error.message);
    process.exitCode = 1;
  });
  bridge.listen(port, '127.0.0.1', () => {
    console.log('Zonely GTA VI simulator listening on http://127.0.0.1:' + port);
  });
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
