import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function fail(message) {
  console.error(message);
  process.exit(1);
}

const swPath = path.join(root, 'sw.js');
if (!existsSync(swPath)) fail(`Missing ${swPath}`);

const sw = readFileSync(swPath, 'utf8');
const cacheMatch = sw.match(/const CACHE\s*=\s*'([^']*)'/);
const filesMatch = sw.match(/const FILES\s*=\s*\[([\s\S]*?)\]/);
if (!cacheMatch || !filesMatch) {
  fail("sw.js must declare const CACHE='...' and const FILES=[...]. The cache name is the hash of those files.");
}

const files = [...filesMatch[1].matchAll(/'([^']*)'/g)].map((match) => match[1]);
if (files.length === 0) fail('sw.js FILES is empty. List the offline shell, including ./index.html.');

for (const file of files) {
  if (file === './') continue;
  if (!file.startsWith('./') || file.includes('..')) {
    fail(`Precache entry '${file}' must be a relative path like ./app.js. Root-absolute paths break GitHub project pages.`);
  }
  const rel = file.slice(2);
  if (!existsSync(path.join(root, rel))) {
    fail(`Precache lists ${file}, but that file is not in the repo. Add the file or remove it from FILES.`);
  }
}

const shellPath = path.join(root, 'index.html');
if (existsSync(shellPath)) {
  const html = readFileSync(shellPath, 'utf8');
  const refs = [...html.matchAll(/(?:src|href)\s*=\s*"(\.\/[^"]+)"/g)].map((match) => match[1]);
  for (const ref of refs) {
    if (!files.includes(ref)) {
      fail(`index.html references ${ref}, which is not in sw.js FILES. Add it to the precache list or the installed app will miss it offline.`);
    }
  }
}

const manifestPath = path.join(root, 'manifest.webmanifest');
if (existsSync(manifestPath)) {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  for (const icon of manifest.icons || []) {
    if (!files.includes(icon.src)) {
      fail(`manifest icon ${icon.src} is not in sw.js FILES. Add it to the precache list.`);
    }
  }
}

function hashPrecache(source, listed) {
  const normalized = source.replace(/const CACHE\s*=\s*'[^']*'/, "const CACHE='moodglow-HASH'");
  const hash = createHash('sha256');
  for (const file of [...listed].sort()) {
    hash.update(file);
    hash.update('\0');
    if (file === './') {
      hash.update('\0');
      continue;
    }
    const rel = file.slice(2);
    const body = rel === 'sw.js'
      ? normalized
      : readFileSync(path.join(root, rel));
    hash.update(body);
    hash.update('\0');
  }
  return `moodglow-${hash.digest('hex').slice(0, 12)}`;
}

const expected = hashPrecache(sw, files);
if (cacheMatch[1] !== expected) {
  fail(
    `Stale offline cache name. sw.js has CACHE='${cacheMatch[1]}' but the precached files hash to '${expected}'. ` +
    `Set const CACHE='${expected}' in sw.js. MoodGlow keeps serving the previous app until this name changes ` +
    `(the miss was moodglow-v1 left in place after the shell changed, then a hand-written moodglow-v3-ambient-lava label).`
  );
}

console.log(`precache ok ${expected}`);
