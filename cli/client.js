import { randomUUID } from 'node:crypto';

import { decodeResponse, encodeRequest, RELAY_PATH } from '../src/protocol.js';

const DISCOVERY_MS = 2000;
const DISCOVERY_GRACE_MS = 150;

export class CliError extends Error {}

export async function connect({ url, device }) {
  const socket = await openSocket(url);
  const waiting = new Map();

  socket.addEventListener('message', (event) => {
    const response = decodeResponse(event.data);
    if (response) waiting.get(response.id)?.(response);
  });
  socket.addEventListener('close', () => {
    for (const notify of waiting.values()) {
      notify({ ok: false, error: 'The dev server closed the connection' });
    }
  });

  function findApps() {
    return new Promise((resolve) => {
      const id = randomUUID();
      const apps = [];
      const finish = () => {
        clearTimeout(timer);
        waiting.delete(id);
        resolve(apps);
      };
      let timer = setTimeout(finish, DISCOVERY_MS);
      waiting.set(id, (response) => {
        if (!response.ok) return finish();
        if (apps.length === 0) {
          clearTimeout(timer);
          timer = setTimeout(finish, DISCOVERY_GRACE_MS);
        }
        apps.push({ id: response.from, ...response.result });
      });
      socket.send(encodeRequest({ id, command: 'ping' }));
    });
  }

  function send(to, command, params, timeoutMs) {
    return new Promise((resolve, reject) => {
      const id = randomUUID();
      const timer = setTimeout(() => {
        waiting.delete(id);
        reject(new CliError(`The app did not answer "${command}" within ${timeoutMs / 1000}s`));
      }, timeoutMs);
      waiting.set(id, (response) => {
        clearTimeout(timer);
        waiting.delete(id);
        if (response.ok) resolve(response.result);
        else reject(new CliError(response.error ?? 'Unknown error in the app'));
      });
      socket.send(encodeRequest({ id, to, command, params }));
    });
  }

  return {
    findApps,
    close: () => socket.close(),
    async selectApp() {
      const apps = await findApps();
      const matches = device ? apps.filter((app) => app.id === device) : apps;
      if (matches.length === 1) {
        const [app] = matches;
        return {
          ...app,
          call: (command, params = {}, timeoutMs = 20_000) => send(app.id, command, params, timeoutMs),
        };
      }
      if (matches.length > 1) {
        throw new CliError(
          `${matches.length} apps are connected. Pick one with --device: ${matches.map((app) => app.id).join(', ')}`
        );
      }
      if (device && apps.length > 0) {
        throw new CliError(`No app called ${device}. Connected: ${apps.map((app) => app.id).join(', ')}`);
      }
      throw new CliError(
        `The dev server at ${url} is running, but the app is not connected to it.\n` +
          'Check that the phone is unlocked with the dev build open and loaded from this server.'
      );
    },
  };
}

function openSocket(url) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url.replace(/^http/, 'ws').replace(/\/+$/, '') + RELAY_PATH);
    socket.addEventListener('open', () => resolve(socket), { once: true });
    socket.addEventListener(
      'error',
      () => reject(new CliError(`No dev server at ${url}. Start it with: npx expo start --dev-client`)),
      { once: true }
    );
  });
}
