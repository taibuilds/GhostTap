#!/usr/bin/env node
import { mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';

import { CliError, connect } from './client.js';
import { centerOf, describeSelector, findElements, formatNode, formatTree, pickElement } from './elements.js';
import { drag, swipe, tap } from './gestures.js';

const HELP = `See and control the app running in a development build.

  ghosttap tree                       What is on screen: role, text, #id, @centre, size
  ghosttap screenshot                 Save a PNG and print its path. 1 px = 1 tap unit
  ghosttap tap 180 420                Tap a position
  ghosttap tap --text "Continue"      Tap by visible text (or --id for a testID)
  ghosttap longpress --id card        Same targets as tap
  ghosttap swipe up                   Finger moves up, so content scrolls down
  ghosttap swipe 300 400 50 400       Drag from one point to another
  ghosttap type "hello" --id name     Focus a field and type (no target: focused field)
  ghosttap wait --text "Done"         Wait until it appears (--gone: disappears)
  ghosttap hide-keyboard
  ghosttap reload                     Reload the JS and wait until the app is back
  ghosttap call open path=refer       Run a command the app registered
  ghosttap apps                       List connected apps

Options
  --text, --id     Target. Waits for it to appear, up to --timeout
  --nth N          Which match, when several fit
  --force          Touch even if covered or disabled
  --shot           Also take a screenshot after the action
  --clear          type: empty the field first
  --submit         type: press return afterwards
  --duration MS    longpress, swipe: how long it takes
  --out FILE       screenshot: where to save
  --scale N        screenshot: 1 by default, 2 or 3 for more detail
  --timeout S      Seconds to wait for a target (default 5)
  --json           Raw JSON output
  --device ID      Which app, when several are connected
  --url URL        Dev server (default $GHOSTTAP_URL or http://localhost:8081)`;

const SETTLE_MS = 700;
const POLL_MS = 250;
const RELOAD_TIMEOUT_S = 30;

const number = (value, name) => {
  const parsed = Number(value);
  if (value === undefined || value === '' || !Number.isFinite(parsed)) {
    throw new CliError(`${name} must be a number, got "${value}"`);
  }
  return parsed;
};

function parse(argv) {
  const string = { type: 'string' };
  const boolean = { type: 'boolean' };
  try {
    const { values, positionals } = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        text: string, id: string, nth: string, force: boolean, shot: boolean, clear: boolean,
        submit: boolean, gone: boolean, duration: string, out: string, scale: string,
        timeout: string, json: boolean, device: string, url: string, help: boolean,
      },
    });
    const [command, ...args] = positionals;
    for (const name of ['nth', 'duration', 'scale', 'timeout']) {
      if (values[name] !== undefined) values[name] = number(values[name], `--${name}`);
    }
    return { command, args, options: { timeout: 5, ...values } };
  } catch (error) {
    throw error instanceof CliError ? error : new CliError(error.message);
  }
}

const hasSelector = (options) => options.id !== undefined || options.text !== undefined;

async function eventually(timeoutSeconds, attempt) {
  const deadline = Date.now() + timeoutSeconds * 1000;
  for (;;) {
    try {
      return await attempt();
    } catch (error) {
      if (!(error instanceof CliError) || Date.now() + POLL_MS > deadline) throw error;
      await sleep(POLL_MS);
    }
  }
}

async function resolveTarget(app, args, options) {
  if (hasSelector(options)) {
    if (args.length > 0) throw new CliError('Give either coordinates or --id/--text, not both');
    const node = await eventually(options.timeout, async () =>
      pickElement(await app.call('tree'), options, options)
    );
    return { point: centerOf(node), name: formatNode(node) };
  }
  if (args.length !== 2) throw new CliError('Where? Give x y, --text or --id');
  const point = [number(args[0], 'x'), number(args[1], 'y')];
  if (point[0] < 0 || point[1] < 0 || point[0] > app.width || point[1] > app.height) {
    throw new CliError(`${point.join(',')} is outside the ${app.width}x${app.height} screen`);
  }
  return { point, name: point.join(',') };
}

async function screenshot(app, options) {
  const shot = await app.call('screenshot', { scale: options.scale ?? 1 });
  const file = resolve(options.out ?? join(tmpdir(), 'ghosttap', `${Date.now()}.png`));
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, Buffer.from(shot.png, 'base64'));
  return {
    file,
    width: shot.width,
    height: shot.height,
    scale: shot.scale,
    ...(shot.complete ? {} : { note: 'iOS could not draw part of the screen, so some of it may be blank' }),
  };
}

function parseParams(args) {
  if (args.length === 1 && args[0].startsWith('{')) {
    try {
      return JSON.parse(args[0]);
    } catch {
      throw new CliError(`Not valid JSON: ${args[0]}. Try key=value instead`);
    }
  }
  return Object.fromEntries(
    args.map((arg) => {
      const split = arg.indexOf('=');
      if (split < 1) throw new CliError(`Expected key=value, got "${arg}"`);
      const [key, value] = [arg.slice(0, split), arg.slice(split + 1)];
      if (process.env.MSYSTEM && /^[a-z]:[\\/]/i.test(value)) {
        throw new CliError(
          `Git Bash changed ${key} to "${value}". Leave out the leading slash, or set MSYS_NO_PATHCONV=1`
        );
      }
      return [key, value];
    })
  );
}

const describeShot = ({ file, width, height, scale, note }) =>
  `${file}\n${width}x${height} at scale ${scale}${note ? `\nNote: ${note}` : ''}`;

const COMMANDS = {
  async tree(app) {
    const tree = await app.call('tree');
    return [tree, formatTree(tree)];
  },
  async screenshot(app, _args, options) {
    const shot = await screenshot(app, options);
    return [shot, describeShot(shot)];
  },
  async tap(app, args, options) {
    const { point, name } = await resolveTarget(app, args, options);
    await app.call('touch', { fingers: tap(point) });
    return [{ point }, `Tapped ${name}`];
  },
  async longpress(app, args, options) {
    const { point, name } = await resolveTarget(app, args, options);
    await app.call('touch', { fingers: tap(point, options.duration ?? 800) }, 40_000);
    return [{ point }, `Long-pressed ${name}`];
  },
  async swipe(app, args, options) {
    let fingers;
    if (args.length === 4) {
      const [x1, y1, x2, y2] = args.map((arg, index) => number(arg, ['x1', 'y1', 'x2', 'y2'][index]));
      fingers = drag([x1, y1], [x2, y2], options.duration);
    } else if (args.length === 1) {
      fingers = swipe(args[0], app, options.duration);
    } else {
      throw new CliError('swipe takes a direction (up, down, left, right) or x1 y1 x2 y2');
    }
    await app.call('touch', { fingers }, 40_000);
    return [{ fingers }, `Swiped ${args.join(' ')}`];
  },
  async type(app, args, options) {
    const text = args.join(' ');
    if (!text && !options.clear && !options.submit) throw new CliError('What should be typed?');
    const target = hasSelector(options) ? await resolveTarget(app, [], options) : null;
    await app.call(
      'type',
      { text, point: target?.point, clear: options.clear, submit: options.submit },
      20_000 + text.length * 100
    );
    return [{ text }, `Typed ${JSON.stringify(text)}${target ? ` into ${target.name}` : ''}`];
  },
  async wait(app, _args, options) {
    if (!hasSelector(options)) throw new CliError('Wait for what? Give --text or --id');
    const name = describeSelector(options);
    await eventually(options.timeout, async () => {
      const isThere = findElements((await app.call('tree')).nodes, options).length > 0;
      if (isThere === Boolean(options.gone)) {
        throw new CliError(`${name} ${options.gone ? 'is still' : 'did not appear'} on screen after ${options.timeout}s`);
      }
    });
    return [{ found: !options.gone }, `${name} ${options.gone ? 'is gone' : 'is on screen'}`];
  },
  async 'hide-keyboard'(app) {
    await app.call('hideKeyboard');
    return [{}, 'Keyboard hidden'];
  },
  async reload(app, _args, _options, connection) {
    const before = new Set((await connection.findApps()).map(({ id }) => id));
    await app.call('reload');
    const id = await eventually(RELOAD_TIMEOUT_S, async () => {
      const fresh = (await connection.findApps()).find((found) => !before.has(found.id));
      if (!fresh) throw new CliError(`The app did not come back within ${RELOAD_TIMEOUT_S}s of reloading`);
      return fresh.id;
    });
    return [{ id }, `Reloaded. The app is now ${id}`];
  },
  async call(app, [name, ...args]) {
    if (!name) throw new CliError('Call what? Give a command name');
    const result = await app.call(name, parseParams(args));
    return [result ?? null, result === undefined ? 'Done' : JSON.stringify(result, null, 2)];
  },
};

async function main() {
  const { command, args, options } = parse(process.argv.slice(2));
  if (!command || options.help) return console.log(HELP);
  if (command !== 'apps' && !Object.hasOwn(COMMANDS, command)) {
    throw new CliError(`Unknown command "${command}". Run ghosttap --help`);
  }

  const url = options.url ?? process.env.GHOSTTAP_URL ?? 'http://localhost:8081';
  const connection = await connect({ url, device: options.device });
  try {
    if (command === 'apps') {
      const apps = await connection.findApps();
      const lines = apps.map(
        (app) => `${app.id}  ${app.platform}  ${app.width}x${app.height}${app.native ? '' : '  (no native module: rebuild needed)'}`
      );
      return console.log(options.json ? JSON.stringify(apps) : lines.join('\n') || 'No apps connected');
    }

    const app = await eventually(command === 'wait' ? options.timeout : 0, () => connection.selectApp());
    const [data, text] = await COMMANDS[command](app, args, options, connection);
    let shot;
    if (options.shot && command !== 'screenshot') {
      await sleep(SETTLE_MS);
      shot = await screenshot(command === 'reload' ? await connection.selectApp() : app, options);
    }
    if (options.json) console.log(JSON.stringify(shot ? { ...data, screenshot: shot } : data));
    else console.log(shot ? `${text}\n${describeShot(shot)}` : text);
  } finally {
    connection.close();
  }
}

main().catch((error) => {
  console.error(error instanceof CliError ? error.message : error);
  process.exitCode = 1;
});
