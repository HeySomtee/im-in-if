import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const temporary = await mkdtemp(path.join(tmpdir(), 'im-in-if-docs-'));
const reserved = createServer();
let child: ReturnType<typeof spawn> | undefined;
let stopped: Promise<void> | undefined;
try {
  const port = await new Promise<number>((resolve, reject) => {
    reserved.once('error', reject);
    reserved.listen(0, '127.0.0.1', () => {
      const address = reserved.address();
      assert.ok(address && typeof address === 'object');
      const port = address.port;
      reserved.close(error => error ? reject(error) : resolve(port));
    });
  });
  child = spawn(process.execPath, ['src/server/start.ts'], {
    cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    env: {...process.env, PORT: String(port), IF_DATA_DIR: temporary,
      FIBER_CONFIG: path.join(temporary, 'unconfigured-fiber.json')},
  });
  const running = child;
  stopped = new Promise(resolve => running.once('close', () => resolve()));
  let output = '';
  running.stdout?.on('data', data => { output = (output + data).slice(-4000); });
  running.stderr?.on('data', data => { output = (output + data).slice(-4000); });
  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => finish(new Error('Documentation smoke startup timed out.')), 15000);
    const inspect = () => {
      if (output.includes(`http://127.0.0.1:${port}`)) finish();
    };
    const fail = (error?: Error) => finish(error ?? new Error('Documentation smoke server exited before readiness.'));
    function finish(error?: Error) {
      clearTimeout(timeout);
      running.stdout?.off('data', inspect);
      running.off('error', fail);
      running.off('exit', failExit);
      error ? reject(error) : resolve();
    }
    const failExit = () => fail();
    running.stdout?.on('data', inspect);
    running.once('error', fail);
    running.once('exit', failExit);
  });
  const landing = await fetch(`http://127.0.0.1:${port}/`, {signal: AbortSignal.timeout(5000)});
  assert.equal(landing.status, 200, 'Build the app before running docs:smoke.');
  assert.match(landing.headers.get('content-type') ?? '', /text\/html/);
  assert.match(await landing.text(), /<div id="root"><\/div>/);
  const response = await fetch(`http://127.0.0.1:${port}/api/rooms`, {signal: AbortSignal.timeout(5000)});
  assert.equal(response.status, 200);
  const rooms = await response.json() as {items: {name: string}[]};
  assert.ok(rooms.items.some(room => room.name === 'Laptop exchange'));
  assert.ok(rooms.items.some(room => room.name === 'Saturday at the hall'));
  console.log('Documentation smoke: isolated startup, HTML and seeded room discovery passed. No wallet or payment actions.');
} finally {
  reserved.close();
  if (child && child.exitCode === null && child.signalCode === null) child.kill();
  if (stopped) await stopped;
  const relative = path.relative(path.resolve(tmpdir()), path.resolve(temporary));
  if (relative.startsWith('..') || path.isAbsolute(relative) || !relative.startsWith('im-in-if-docs-')) {
    throw new Error('Refusing to remove a directory outside the documentation smoke workspace.');
  }
  await rm(temporary, {recursive: true, force: true});
}
