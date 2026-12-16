import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function fail(message) {
  console.error(message);
  process.exit(1);
}

function read(name) {
  return readFileSync(path.join(root, name), 'utf8');
}

const app = read('app.js');
const block = app.match(/const palettes = \{([\s\S]*?)\n  \};/);
if (!block) {
  fail('Keep the light modes in app.js as `const palettes = { ... };`. That object is the source of truth for the other copies.');
}

const keys = [...block[1].matchAll(/^\s+([a-z][a-z0-9]*)\s*:/gm)].map((match) => match[1]);
if (keys.length === 0) fail('No palette keys found in app.js. Each mode needs a `name: [[r,g,b], ...]` entry.');
if (new Set(keys).size !== keys.length) fail(`Duplicate palette keys in app.js: ${keys.join(', ')}.`);

const htmlModes = [...read('index.html').matchAll(/data-mode="([^"]+)"/g)].map((match) => match[1]);
const cssOrbs = [...read('styles.css').matchAll(/\.([A-Za-z0-9]+)Orb\b/g)]
  .map((match) => match[1])
  .filter((name) => name !== 'mode' || keys.includes('mode'));

const readmeMatch = read('README.md').match(/(\d+)\s+light modes:\s*([^\n]+)/i);
if (!readmeMatch) {
  fail('README.md must contain one line of the form "N light modes: Lava, Romantic, ...", with N and the names matching app.js palettes.');
}
const readmeNames = readmeMatch[2].split(',').map((part) => part.trim().toLowerCase()).filter(Boolean);
const readmeCount = Number(readmeMatch[1]);

const guide = read('IPHONE_GITHUB_GUIDE.md');
const useIt = guide.split(/^## /m).find((section) => section.startsWith('6. Use it'));
const choose = useIt && useIt.split('\n').find((line) => /^\d+\.\s+Choose\s+/.test(line));
if (!choose) {
  fail('IPHONE_GITHUB_GUIDE.md section "6. Use it" must have a numbered "Choose <modes>." step that lists every palette key.');
}
const guideNames = [...choose.matchAll(/\b([A-Za-z][a-z0-9]*)\b/g)]
  .map((match) => match[1].toLowerCase())
  .filter((name) => name !== 'choose' && name !== 'or');

function diff(label, actual) {
  const missing = keys.filter((key) => !actual.includes(key));
  const extra = actual.filter((key) => !keys.includes(key));
  const duplicate = actual.filter((key, index) => actual.indexOf(key) !== index);
  if (missing.length === 0 && extra.length === 0 && duplicate.length === 0) return '';
  return `${label}: missing [${missing.join(', ')}], extra [${extra.join(', ')}]${duplicate.length ? `, duplicate [${[...new Set(duplicate)].join(', ')}]` : ''}.`;
}

const problems = [
  diff('index.html data-mode buttons', htmlModes),
  diff('styles.css .{mode}Orb rules', cssOrbs),
  diff('README light modes', readmeNames),
  diff('IPHONE_GITHUB_GUIDE.md Choose step', guideNames)
].filter(Boolean);

if (readmeCount !== keys.length || readmeNames.length !== keys.length) {
  problems.push(`README says ${readmeCount} light modes and lists ${readmeNames.length}; app.js has ${keys.length} palettes.`);
}

if (problems.length) {
  fail(
    `Mode catalog drifted. app.js palettes are the source of truth (${keys.join(', ')}). ` +
    'Update index.html data-mode buttons, styles.css .{mode}Orb rules, the README "N light modes:" line, and the Choose step in IPHONE_GITHUB_GUIDE.md so they list exactly those modes.\n' +
    problems.join('\n')
  );
}

console.log(`modes ok ${keys.join(', ')}`);
