import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { fileURLToPath } from 'node:url';

const root = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function fail(message) {
  console.error(message);
  process.exit(1);
}

function show(value) {
  if (typeof value === 'number' && !Number.isFinite(value)) return String(value);
  return JSON.stringify(value);
}

function assertEqual(actual, expected, label) {
  if (actual !== expected) {
    fail(`${label}: got ${show(actual)}, expected ${show(expected)}.`);
  }
}

const require = createRequire(pathToFileURL(path.join(root, 'settings.js')));
let settings;
try {
  settings = require(path.join(root, 'settings.js'));
} catch (error) {
  fail(`settings.js must load in Node and the browser. ${error.message}`);
}

const { SETTINGS_VERSION, readSlider, readMode, resolveStoredMode, isPlayableAudio } = settings;
const accept = 'audio/*,.mp3,.m4a,.wav,.aac,.flac,.ogg';
const keys = ['lava', 'romantic', 'velvet', 'aurora', 'candle', 'dream', 'deep'];

assertEqual(readSlider('82', 100, 15, 100), 82, 'a stored brightness inside the slider range must be kept');
assertEqual(readSlider('50', 72, 10, 95), 50, 'a stored smoothness inside the slider range must be kept');
assertEqual(readSlider(null, 100, 15, 100), 100, 'missing slider storage uses the control default');
assertEqual(readSlider('', 76, 15, 100), 76, 'blank slider storage uses the control default');
assertEqual(readSlider('nope', 100, 15, 100), 100, 'non-numeric slider storage uses the control default');
assertEqual(readSlider('999', 100, 15, 100), 100, 'a slider value above max is clamped to max');
assertEqual(readSlider('-4', 70, 20, 100), 20, 'a slider value below min is clamped to min');
assertEqual(readSlider('  70  ', 100, 20, 100), 70, 'slider storage may have surrounding spaces');

assertEqual(readMode('velvet', keys, ''), 'velvet', 'a known mode is kept');
assertEqual(readMode('nope', keys, ''), '', 'an unknown mode is rejected instead of being drawn');
assertEqual(resolveStoredMode(SETTINGS_VERSION, 'velvet', keys), 'velvet', 'the current settings version must not reset a chosen mode');
assertEqual(resolveStoredMode('2', 'romantic', keys), 'lava', 'a pre-lava settings version still migrates to lava once');
assertEqual(resolveStoredMode(null, 'romantic', keys), 'lava', 'missing settings version migrates to lava');
assertEqual(resolveStoredMode(SETTINGS_VERSION, 'nope', keys), 'lava', 'a current version with an unknown mode falls back to lava');

assertEqual(isPlayableAudio({ type: 'audio/mpeg', name: 'a.mp3' }, accept), true, 'audio MIME types are playable');
assertEqual(isPlayableAudio({ type: '', name: 'song.m4a' }, accept), true, 'an empty MIME type still allows an extension from the accept attribute');
assertEqual(isPlayableAudio({ type: 'application/octet-stream', name: 'song.wav' }, accept), true, 'a generic MIME type still allows an extension from the accept attribute');
assertEqual(isPlayableAudio({ type: 'application/pdf', name: 'notes.pdf' }, accept), false, 'a PDF is not audio');
assertEqual(isPlayableAudio({ type: '', name: 'notes.pdf' }, accept), false, 'a PDF with no MIME type is not audio');
assertEqual(isPlayableAudio({ type: '', name: 'song.mp3' }, 'audio/*,.wav'), false, 'extensions come from the accept attribute, not a second hard-coded list');
assertEqual(isPlayableAudio({ type: 'audio/mpeg', name: 'song.mp3' }, 'audio/*,.wav'), true, 'an audio MIME type stays playable when the extension list changes');
assertEqual(isPlayableAudio(null, accept), false, 'missing file is not audio');

const app = readFileSync(path.join(root, 'app.js'), 'utf8');
const html = readFileSync(path.join(root, 'index.html'), 'utf8');
const sw = readFileSync(path.join(root, 'sw.js'), 'utf8');

for (const token of ['resolveStoredMode(', 'readSlider(', 'readMode(', 'isPlayableAudio(']) {
  if (!app.includes(token)) {
    fail(
      `app.js must call ${token} from settings.js. Stored mode, slider, and file values used to be copied straight into the page ` +
      '(localStorage || default, and any chosen file).'
    );
  }
}

if (!app.includes('isPlayableAudio(file, fileInput.accept)')) {
  fail('Call isPlayableAudio(file, fileInput.accept) so extensions stay in the accept attribute. Both uploads passed any file to createObjectURL.');
}

const audioGate = app.indexOf('isPlayableAudio(');
const objectUrl = app.indexOf('createObjectURL');
if (objectUrl < 0 || audioGate > objectUrl) {
  fail('Reject non-audio files with isPlayableAudio before URL.createObjectURL. The accept attribute is only a hint.');
}

if (/!==\s*['"]3['"]/.test(app)) {
  fail(
    "Don't compare moodglow-settings-version to a hard-coded '3' in app.js. Use SETTINGS_VERSION from settings.js. " +
    'The lava update compared that string twice, so the next bump can reset the mode on every visit or never migrate.'
  );
}

const settingsTag = html.indexOf('src="./settings.js"');
const appTag = html.indexOf('src="./app.js"');
if (settingsTag < 0 || appTag < 0 || settingsTag > appTag) {
  fail('index.html must load ./settings.js before ./app.js.');
}

if (!sw.includes("'./settings.js'")) {
  fail("Add './settings.js' to sw.js FILES. index.html loads it, and the cache-first shell will miss it offline if the precache list omits it.");
}

console.log('settings ok');
