const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

/** Starts the server on its own port and returns helpers bound to it. */
async function startTestServer({ port, env = {}, nodeArgs = [] }) {
  const api = `http://127.0.0.1:${port}`;
  const server = spawn(process.execPath, [...nodeArgs, 'server.js'], {
    cwd: __dirname,
    env: { ...process.env, PORT: String(port), NODE_ENV: 'test', ...env },
    stdio: 'ignore',
  });
  const createdOutputs = [];
  let passed = 0;
  let visitors = 0;

  async function convert(name, data, type, target, { quality, headers, signal } = {}) {
    const form = new FormData();
    form.append('files', new Blob([data]), name);
    form.append('formats', JSON.stringify([{ name, type, target, quality }]));
    // Behind a trusted proxy each call is a new visitor, so long suites stay under the rate limit
    const visitor = env.TRUST_PROXY_HOPS ? { 'X-Forwarded-For': `198.51.100.${++visitors}` } : {};
    const response = await fetch(`${api}/api/convert`, { method: 'POST', body: form, headers: { ...visitor, ...headers }, signal });
    if (response.ok) {
      const { files } = await response.clone().json();
      createdOutputs.push(...files.map((file) => path.join(__dirname, file.path)));
    }
    return response;
  }

  /** Converts one file and returns the bytes of the result. Throws unless the conversion succeeds. */
  async function convertToBuffer(...args) {
    const response = await convert(...args);
    if (!response.ok) throw new Error(`${args[0]} -> ${args[3]} returned ${response.status}: ${await response.text()}`);
    const { files } = await response.json();
    return Buffer.from(await (await fetch(api + files[0].path)).arrayBuffer());
  }

  async function check(name, fn) {
    const started = Date.now();
    await fn();
    passed += 1;
    console.log(`PASS  ${name} (${Date.now() - started} ms)`);
  }

  async function stop() {
    server.kill();
    await Promise.all(createdOutputs.map((file) => fs.promises.rm(file, { force: true })));
  }

  for (let attempt = 0; ; attempt++) {
    try {
      if ((await fetch(`${api}/health`)).ok) break;
    } catch {
      // Not listening yet
    }
    if (attempt === 75) {
      await stop();
      throw new Error('Backend server failed to start within timeout');
    }
    await new Promise((r) => setTimeout(r, 200));
  }

  return { api, convert, convertToBuffer, check, stop, passedCount: () => passed };
}

/** Runs a suite against its own server and exits with an error code if anything fails. */
async function runSuite(name, options, suite) {
  let server;
  try {
    server = await startTestServer(options);
    await suite(server);
    console.log(`\nALL ${server.passedCount()} ${name} TESTS PASSED`);
  } catch (err) {
    console.error(`${name} TESTS FAILED:`, err);
    process.exitCode = 1;
  } finally {
    await server?.stop();
  }
}

module.exports = { runSuite };
