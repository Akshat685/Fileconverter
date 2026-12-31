/**
 * Limits how many conversions run at once, and stops their work when the client leaves or time runs out.
 */
const { AsyncLocalStorage } = require('node:async_hooks');
const { HttpError } = require('./httpError');

// How long to wait for cancelled work to stop before giving its slot away
const STOP_GRACE_MS = 10 * 1000;

const jobSignals = new AsyncLocalStorage();

/** The abort signal of the conversion that is calling, or undefined outside of one. */
function currentJobSignal() {
  return jobSignals.getStore();
}

function throwIfJobStopped() {
  if (currentJobSignal()?.aborted) throw new HttpError(499, 'Conversion cancelled.');
}

/** A first-come, first-served limit. A waiting caller leaves the queue if its signal aborts. */
function createLimiter(max) {
  let active = 0;
  const waiting = [];

  return {
    async acquire(signal) {
      if (signal?.aborted) throw new HttpError(499, 'Conversion cancelled.');
      if (active < max) {
        active += 1;
        return;
      }
      await new Promise((resolve, reject) => {
        const start = () => {
          signal?.removeEventListener('abort', leave);
          resolve();
        };
        const leave = () => {
          waiting.splice(waiting.indexOf(start), 1);
          reject(new HttpError(499, 'Conversion cancelled.'));
        };
        signal?.addEventListener('abort', leave, { once: true });
        waiting.push(start);
      });
    },
    release() {
      const next = waiting.shift();
      if (next) next();
      else active -= 1;
    },
  };
}

const conversionSlots = createLimiter(Math.max(1, parseInt(process.env.MAX_CONCURRENT_CONVERSIONS, 10) || 2));

/**
 * Runs one conversion when a slot is free. Time spent waiting does not count towards the timeout.
 * The slot is held until the work has really stopped, so stopped jobs cannot pile up.
 */
async function runConversion(work, { clientSignal, timeoutMs }) {
  await conversionSlots.acquire(clientSignal);

  const job = new AbortController();
  const stop = () => job.abort();
  clientSignal.addEventListener('abort', stop, { once: true });
  const timer = setTimeout(stop, timeoutMs);
  let graceTimer;
  const gaveUp = new Promise((_, reject) => {
    job.signal.addEventListener('abort', () => {
      graceTimer = setTimeout(() => reject(new Error('Conversion did not stop in time.')), STOP_GRACE_MS);
    });
  });

  try {
    await Promise.race([jobSignals.run(job.signal, work), gaveUp]);
  } catch (err) {
    if (clientSignal.aborted) throw new HttpError(499, 'Conversion cancelled.');
    if (job.signal.aborted) {
      throw new HttpError(504, `Conversion timed out after ${Math.round(timeoutMs / 1000)} seconds.`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
    clearTimeout(graceTimer);
    clientSignal.removeEventListener('abort', stop);
    conversionSlots.release();
  }
}

module.exports = { createLimiter, currentJobSignal, runConversion, throwIfJobStopped };
