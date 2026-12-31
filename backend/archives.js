/** Converts between ZIP and 7Z by unpacking the archive and packing its files again. */
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const fs = require('node:fs/promises');
const path = require('node:path');
const { promisify } = require('node:util');
const { path7za } = require('7zip-bin');
const { HttpError } = require('./httpError');
const { currentJobSignal, throwIfJobStopped } = require('./jobs');

const execFileAsync = promisify(execFile);

const MAX_ENTRIES = 10_000;
const MAX_UNPACKED_BYTES = 500 * 1024 * 1024;
// Unpacking needs as much memory as the dictionary the archive was made with. 7-Zip's own presets use up to 64 MB
// in the version bundled here.
const MAX_DICTIONARY_BYTES = 128 * 1024 * 1024;
const MAX_LISTING_BYTES = 16 * 1024 * 1024;

const PACK_OPTIONS = {
  zip: ['-tzip', '-mx=5', '-mmt=1'],
  // The default level needs a bigger dictionary and several threads, which is too much for a small server
  '7z': ['-t7z', '-mx=3', '-md=16m', '-mmt=1'],
};

function run7za(args, options = {}) {
  return execFileAsync(path7za, args, {
    // Without a UTF-8 locale, 7-Zip on Linux garbles names that are not English
    env: { ...process.env, LC_ALL: 'C.UTF-8' },
    maxBuffer: MAX_LISTING_BYTES,
    killSignal: 'SIGKILL',
    ...options,
    signal: currentJobSignal(),
  });
}

/** Goes by content, because 7-Zip would otherwise accept other formats that carry a .zip or .7z name. */
async function detectArchiveType(filePath) {
  const handle = await fs.open(filePath);
  try {
    const { buffer, bytesRead } = await handle.read(Buffer.alloc(6), 0, 6, 0);
    const start = buffer.subarray(0, bytesRead);
    if (start.toString('latin1', 0, 2) === 'PK') return 'zip';
    if (start.equals(Buffer.from([0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c]))) return '7z';
    return null;
  } finally {
    await handle.close();
  }
}

/** Reads sizes such as "LZMA2:26" (a power of two), "LZMA:96m" and "PPMD:o6:mem1g". */
function largestDictionary(method) {
  const units = { b: 1, k: 1024, m: 1024 ** 2, g: 1024 ** 3 };
  const sizes = [...method.matchAll(/(?:LZMA2?:|mem)(\d+)([bkmg]?)/gi)].map(([, number, unit]) =>
    unit ? Number(number) * units[unit.toLowerCase()] : 2 ** Number(number)
  );
  return Math.max(0, ...sizes);
}

/** Refuses archives that are unsafe or too large, using only their file list. */
function checkListing(listing, displayName) {
  let entries = 0;
  let files = 0;
  let bytes = 0;
  for (const block of listing.split(/\r?\n\r?\n/)) {
    const fields = Object.fromEntries([...block.matchAll(/^([A-Z][A-Za-z ]*) = (.*?)\r?$/gm)].map(([, key, value]) => [key, value]));
    if (fields.Path === undefined) continue;
    entries += 1;
    if (fields.Encrypted === '+') {
      throw new HttpError(400, `"${displayName}" is password protected. Remove the password and try again.`);
    }
    // Links and devices could point at the server's own files
    if (/(^|\s)[lbcps][rwxsStT-]{9}/.test(fields.Attributes || '') || fields['Symbolic Link']) {
      throw new HttpError(400, `"${displayName}" contains links to other files, which are not supported.`);
    }
    if (largestDictionary(fields.Method || '') > MAX_DICTIONARY_BYTES) {
      throw new HttpError(413, `"${displayName}" needs too much memory to unpack.`);
    }
    if (!/^D/.test(fields.Attributes || '') && fields.Folder !== '+') files += 1;
    bytes += Number(fields.Size) || 0;
  }
  if (files === 0) throw new HttpError(400, `"${displayName}" contains no files.`);
  if (entries > MAX_ENTRIES) {
    throw new HttpError(413, `"${displayName}" contains more than ${MAX_ENTRIES.toLocaleString('en-US')} files.`);
  }
  if (bytes > MAX_UNPACKED_BYTES) {
    throw new HttpError(413, `"${displayName}" is larger than ${MAX_UNPACKED_BYTES / 1024 ** 2} MB when unpacked.`);
  }
}

/** Makes everything readable, and confirms that only ordinary files and folders were unpacked. */
async function checkUnpacked(dir, displayName) {
  await fs.chmod(dir, (await fs.stat(dir)).mode | 0o700);
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const entryPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await checkUnpacked(entryPath, displayName);
    } else if (entry.isFile()) {
      const { mode } = await fs.stat(entryPath);
      if ((mode & 0o400) === 0) await fs.chmod(entryPath, mode | 0o600);
    } else {
      throw new HttpError(400, `"${displayName}" contains links to other files, which are not supported.`);
    }
  }
}

async function convertArchive(inputPath, outputPath, format, displayName, tempRoot) {
  if (!PACK_OPTIONS[format]) throw new HttpError(400, `Unsupported archive format: ${format}.`);
  const type = await detectArchiveType(inputPath);
  if (!type) throw new HttpError(400, `"${displayName}" is not a valid ZIP or 7Z file.`);
  const unreadable = (err) => {
    throwIfJobStopped();
    console.warn(`7-Zip could not read an archive: exit code ${err.code}`);
    return new HttpError(400, `"${displayName}" is damaged, or uses a feature that is not supported.`);
  };

  // The password is only there so that 7-Zip never stops to ask for one
  const readOptions = [`-t${type}`, '-pnone', '-sccUTF-8', '-bsp0'];
  let listing;
  try {
    listing = (await run7za(['l', '-slt', '-ba', ...readOptions, '--', inputPath])).stdout;
  } catch (err) {
    if (err.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') {
      throw new HttpError(413, `"${displayName}" contains too many files.`);
    }
    if (/encrypted archive/i.test(`${err.stdout}${err.stderr}`)) {
      throw new HttpError(400, `"${displayName}" is password protected. Remove the password and try again.`);
    }
    throw unreadable(err);
  }
  checkListing(listing, displayName);

  const tempDir = path.join(tempRoot, `archive_${crypto.randomUUID()}`);
  await fs.mkdir(tempDir);
  try {
    try {
      // -aou keeps both files when two entries have the same name
      await run7za(['x', '-y', '-aou', '-bso0', ...readOptions, `-o${tempDir}`, '--', inputPath]);
    } catch (err) {
      throw unreadable(err);
    }
    await checkUnpacked(tempDir, displayName);
    throwIfJobStopped();
    await run7za(['a', ...PACK_OPTIONS[format], '-bso0', '-bsp0', '--', outputPath, '.'], { cwd: tempDir });
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch((err) => {
      console.warn(`Failed to clean up an unpacked archive: ${err.code}`);
    });
  }
}

module.exports = { convertArchive };
