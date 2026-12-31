/** Checks that conversions queue, that a full server says so, and that abandoned work really stops. */
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { runSuite } = require('./test_helpers');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** A clip that needs many times the 5 second limit to convert to WEBM, even on a fast machine. */
function createSlowVideo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-jobs-'));
  try {
    const file = path.join(dir, 'slow.mp4');
    const source = 'testsrc2=size=1920x1080:rate=30:duration=90';
    execFileSync(require('ffmpeg-static'), ['-loglevel', 'error', '-f', 'lavfi', '-i', source, '-preset', 'ultrafast', '-crf', '40', file]);
    return fs.readFileSync(file);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const env = {
  MAX_CONCURRENT_CONVERSIONS: '1',
  MAX_PENDING_REQUESTS: '2',
  CONVERSION_TIMEOUT: '5000',
  TRUST_PROXY_HOPS: '1',
};

runSuite('JOB LIMIT', { port: 5058, env }, async ({ api, convert, check }) => {
  const video = createSlowVideo();
  const visitor = (n) => ({ 'X-Forwarded-For': `203.0.113.${n}` });
  const convertText = () => convert('a.txt', 'hello', 'document', 'rtf', { headers: visitor(1) });

  await check('Cancelling frees the slot and stops the work', async () => {
    const cancel = new AbortController();
    const slow = convert('slow.mp4', video, 'video', 'webm', { signal: cancel.signal, headers: visitor(1) });
    slow.catch(() => {});
    await wait(1500);
    const waitingStarted = Date.now();
    const queued = convertText();
    await wait(500);
    cancel.abort();
    assert.equal((await queued).status, 200);
    const waited = Date.now() - waitingStarted;
    assert.ok(waited >= 500, 'The second conversion should have waited for the slot');
    assert.ok(waited < 3400, `Slot was still held ${waited} ms later, until the timeout`);
  });

  await check('A slow conversion times out with 504, then the queue moves on', async () => {
    const slow = convert('slow.mp4', video, 'video', 'webm', { headers: visitor(1) });
    await wait(500);
    const queued = convertText();
    assert.equal((await slow).status, 504);
    assert.equal((await queued).status, 200, 'Waiting must not count towards the timeout');
  });

  await check('Too many requests in progress returns 503, then recovers', async () => {
    const cancel = new AbortController();
    const busy = [1, 2].map(() => convert('slow.mp4', video, 'video', 'webm', { signal: cancel.signal, headers: visitor(1) }));
    busy.forEach((request) => request.catch(() => {}));
    await wait(1500);
    const refused = await convertText();
    assert.equal(refused.status, 503);
    assert.equal(refused.headers.get('retry-after'), '30');
    cancel.abort();
    await wait(1000);
    assert.equal((await convertText()).status, 200);
  });

  await check('No partial output is left behind by stopped conversions', async () => {
    await wait(500);
    const leftovers = fs.readdirSync(path.join(__dirname, 'converted')).filter((name) => /^slow_.*\.webm$/.test(name));
    assert.deepEqual(leftovers, []);
  });

  await check('Rate limits apply to each visitor, not to the proxy', async () => {
    const post = (n) => fetch(`${api}/api/convert`, { method: 'POST', headers: visitor(n) });
    const statuses = [];
    for (let i = 0; i < 31; i++) statuses.push((await post(50)).status);
    assert.deepEqual([...new Set(statuses.slice(0, 30))], [400]);
    assert.equal(statuses[30], 429);
    assert.equal((await post(51)).status, 400, 'Another visitor must not be blocked');
  });
});
