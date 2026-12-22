import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { WebSocket, WebSocketServer } from 'ws';

import { connect } from '../src/connection.js';
import { RELAY_PATH } from '../src/protocol.js';

const CLI = fileURLToPath(new URL('../cli/ghosttap.js', import.meta.url));
const PNG = 'iVBORw0KGgo=';

const node = (over) => ({
  parent: null, role: 'view', id: null, label: null, value: null, x: 0, y: 0, width: 100, height: 40,
  enabled: true, selected: false, focused: false, hittable: true, ...over,
});
const NODES = [
  node({ role: 'button', id: 'go', label: 'Continue', x: 100, y: 700 }),
  node({ parent: 0, role: 'text', label: 'Continue', x: 110, y: 710, width: 80, height: 20 }),
  node({ role: 'button', label: 'Hidden', hittable: false }),
  node({ role: 'button', label: 'Row', y: 100 }),
  node({ role: 'button', label: 'Row', y: 200 }),
  node({ role: 'input', id: 'email', y: 300 }),
  node({ role: 'button', label: 'Low', y: 600 }),
];

let url;
let relay;
let app;
let calls;
let keyboard;
let appearsAfter;

function startApp(clientId) {
  return connect({
    devServerUrl: url,
    clientId,
    handlers: {
      ping: () => ({ platform: 'ios 26', native: true, width: 400, height: 800 }),
      tree: () => {
        const late = appearsAfter-- > 0 ? [] : [node({ role: 'text', label: 'Late' })];
        return { nodes: [...NODES, ...late], keyboard };
      },
      touch: (params) => void calls.push(['touch', params.fingers]),
      type: (params) => void calls.push(['type', params]),
      screenshot: ({ scale }) => ({ width: 400, height: 800, scale, complete: true, png: PNG }),
      open: (params) => void calls.push(['open', params]),
      reload: () =>
        void setTimeout(() => {
          app.stop();
          setTimeout(() => (app = startApp('ios-reloaded')), 500);
        }, 50),
      fail: () => {
        throw new Error('it broke');
      },
    },
  });
}

function cli(...args) {
  return new Promise((resolve) => {
    execFile(process.execPath, [CLI, ...args, '--url', url], (error, stdout, stderr) =>
      resolve({ code: error?.code ?? 0, out: stdout.trim(), err: stderr.trim() })
    );
  });
}

const startRelay = (port = 0) =>
  new Promise((resolve) => {
    const http = createServer();
    const wss = new WebSocketServer({ server: http, path: RELAY_PATH });
    wss.on('connection', (socket) =>
      socket.on('message', (data, binary) => {
        for (const other of wss.clients) {
          if (other !== socket && other.readyState === WebSocket.OPEN) other.send(data, { binary });
        }
      })
    );
    http.listen(port, '127.0.0.1', () =>
      resolve({
        port: http.address().port,
        stop: () => {
          for (const client of wss.clients) client.terminate();
          return new Promise((done) => http.close(done));
        },
      })
    );
  });

before(async () => {
  if (process.env.GHOSTTAP_TEST_URL) {
    url = process.env.GHOSTTAP_TEST_URL;
  } else {
    relay = await startRelay();
    url = `http://127.0.0.1:${relay.port}`;
  }
  app = startApp('ios-1');
});
beforeEach(() => {
  calls = [];
  keyboard = null;
  appearsAfter = 0;
});
after(async () => {
  app.stop();
  await relay?.stop();
});

test('lists apps and prints the tree', async () => {
  assert.equal((await cli('apps')).out, 'ios-1  ios 26  400x800');
  const { out } = await cli('tree');
  assert.match(out, /^button "Continue" #go @150,720 100x40\n  text "Continue"/);
  assert.match(out, /"Hidden".*\[covered/);
});

test('taps by text, preferring the button over its label', async () => {
  const { code, out } = await cli('tap', '--text', 'continue');
  assert.equal(code, 0, out);
  assert.deepEqual(calls, [['touch', [[[150, 720, 0], [150, 720, 60]]]]]);
});

test('taps by id and by position', async () => {
  await cli('tap', '--id', 'go');
  await cli('tap', '10', '20');
  assert.deepEqual(calls.map(([, fingers]) => fingers[0][0]), [[150, 720, 0], [10, 20, 0]]);
});

test('refuses unclear, covered, missing and off-screen targets without touching', async () => {
  const quick = ['--timeout', '0'];
  assert.match((await cli('tap', '--text', 'Row', ...quick)).err, /matches 2 elements[\s\S]*--nth 2/);
  assert.match((await cli('tap', '--text', 'Hidden', ...quick)).err, /covered/);
  assert.match((await cli('tap', '--text', 'Nope', ...quick)).err, /Nothing on screen/);
  assert.match((await cli('tap', '999', '20')).err, /outside/);
  assert.match((await cli('tap', 'a', '20')).err, /must be a number/);
  keyboard = { screenX: 0, screenY: 500, width: 400, height: 300 };
  assert.match((await cli('tap', '--text', 'Low', ...quick)).err, /keyboard/);
  assert.deepEqual(calls, []);
});

test('--nth and --force override those refusals', async () => {
  await cli('tap', '--text', 'Row', '--nth', '2');
  await cli('tap', '--text', 'Hidden', '--force');
  assert.deepEqual(calls.map(([, fingers]) => fingers[0][0]), [[50, 220, 0], [50, 20, 0]]);
});

test('waits for elements to appear', async () => {
  appearsAfter = 2;
  assert.equal((await cli('wait', '--text', 'Late')).code, 0);
  appearsAfter = 99;
  const missing = await cli('wait', '--text', 'Late', '--timeout', '0.3');
  assert.equal(missing.code, 1);
  assert.match(missing.err, /did not appear/);
});

test('swipes, types and calls app commands', async () => {
  await cli('swipe', 'up');
  await cli('type', 'a@b.co', '--id', 'email', '--clear', '--submit');
  await cli('call', 'open', '{"path":"/refer"}');
  await cli('call', 'open', 'path=/scan?id=1');
  assert.deepEqual(calls, [
    ['touch', [[[200, 600, 0], [200, 200, 300]]]],
    ['type', { text: 'a@b.co', point: [50, 320], clear: true, submit: true }],
    ['open', { path: '/refer' }],
    ['open', { path: '/scan?id=1' }],
  ]);
});

test('saves screenshots', async () => {
  const file = join(tmpdir(), `ghosttap-test-${process.pid}.png`);
  const { out } = await cli('screenshot', '--out', file);
  assert.ok(out.startsWith(file));
  assert.deepEqual(await readFile(file), Buffer.from(PNG, 'base64'));
  await rm(file);
});

test('reports app errors and unknown commands', async () => {
  assert.deepEqual(await cli('call', 'fail'), { code: 1, out: '', err: 'it broke' });
  assert.match((await cli('call', 'nope')).err, /Unknown command "nope"/);
  assert.match((await cli('dance')).err, /Unknown command "dance"/);
});

test('asks which app when two are connected', async () => {
  const second = startApp('ios-2');
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.match((await cli('tap', '1', '1')).err, /2 apps are connected/);
  assert.equal((await cli('tap', '1', '1', '--device', 'ios-2')).code, 0);
  assert.equal(calls.length, 1);
  second.stop();
});

test('reload waits for the app to come back', async () => {
  const { code, out } = await cli('reload');
  assert.equal(code, 0, out);
  assert.match(out, /now ios-reloaded/);
  app.stop();
  app = startApp('ios-1');
  assert.equal((await cli('wait', '--text', 'Continue')).code, 0);
});

test('rejects paths rewritten by Git Bash', async () => {
  const before = process.env.MSYSTEM;
  process.env.MSYSTEM = 'MINGW64';
  try {
    assert.match((await cli('call', 'open', 'path=C:/Program Files/Git/refer')).err, /leading slash/);
  } finally {
    if (before === undefined) delete process.env.MSYSTEM;
    else process.env.MSYSTEM = before;
  }
  assert.deepEqual(calls, []);
});

test('explains a missing app and a missing dev server', async () => {
  app.stop();
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.match((await cli('tree')).err, /app is not connected/);
  app = startApp('ios-1');
  const realUrl = url;
  url = 'http://127.0.0.1:1';
  assert.match((await cli('tree')).err, /No dev server/);
  url = realUrl;
});

test('reconnects after the dev server restarts', { skip: Boolean(process.env.GHOSTTAP_TEST_URL) }, async () => {
  const { port } = relay;
  await relay.stop();
  relay = await startRelay(port);
  await new Promise((resolve) => setTimeout(resolve, 2000));
  assert.match((await cli('apps')).out, /ios-1/);
});
