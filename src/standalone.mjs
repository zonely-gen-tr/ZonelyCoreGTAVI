import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createInterface } from 'node:readline';
import { stripVTControlCharacters } from 'node:util';
import { ActionError } from './bridge.mjs';

export function startStandaloneServer({ executable, args, directory, notice = () => {} }) {
  const env = { ...process.env };
  delete env.ZONELY_BRIDGE_TOKEN;
  delete env.ZONELY_PREVIEW_TOKEN;
  const child = spawn(executable, args, {
    cwd: directory,
    env,
    shell: false,
    stdio: ['pipe', 'pipe', 'inherit'],
    windowsHide: true,
  });
  const waiting = new Map();
  let available = true;

  function stopWaiting() {
    available = false;
    for (const waiter of waiting.values()) {
      waiter.reject(new ActionError(503, 'server_disconnected'));
    }
  }

  child.on('error', error => {
    notice('Dedicated server could not start: ' + error.message);
    stopWaiting();
  });
  child.on('exit', stopWaiting);
  child.stdin.on('error', stopWaiting);
  createInterface({ input: child.stdout, crlfDelay: Infinity }).on('line', line => {
    const plain = stripVTControlCharacters(line);
    const receipt = /(?:^|\s)ZONELY_ACK ([a-f0-9]{32}) (status|announce) (\d{1,6})$/.exec(plain);
    if (!receipt) {
      notice(line);
      return;
    }

    const [, nonce, action, count] = receipt;
    const waiter = waiting.get(nonce);
    if (waiter?.action === action) {
      waiter.resolve({ players: Number(count) });
    }
  });

  function dispatch(action, encoded = '') {
    if (!available || !child.stdin.writable) {
      return Promise.reject(new ActionError(503, 'server_disconnected'));
    }
    if (waiting.size >= 32) {
      return Promise.reject(new ActionError(429, 'server_busy'));
    }

    return new Promise((resolve, reject) => {
      const nonce = randomBytes(16).toString('hex');
      const command = action === 'status' ? 'zonely_status' : 'zonely_announce';
      const timer = setTimeout(() => finish(reject, new ActionError(504, 'server_confirmation_timeout')), 4_000);

      function finish(callback, data) {
        if (!waiting.delete(nonce)) return;
        clearTimeout(timer);
        callback(data);
      }

      waiting.set(nonce, {
        action,
        resolve: value => finish(resolve, value),
        reject: error => finish(reject, error),
      });
      const suffix = encoded ? ' ' + encoded : '';
      child.stdin.write(command + ' ' + nonce + suffix + '\n', error => {
        if (error) finish(reject, new ActionError(503, 'server_disconnected'));
      });
    });
  }

  return {
    async status() {
      return dispatch('status');
    },
    async announce(message) {
      const result = await dispatch('announce', Buffer.from(message, 'utf8').toString('hex'));
      return { ...result, message };
    },
    close() {
      stopWaiting();
      child.kill();
    },
  };
}
