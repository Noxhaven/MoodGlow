import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function fail(message) {
  console.error(message);
  process.exit(1);
}

const source = readFileSync(path.join(root, 'sw.js'), 'utf8');
const match = source.match(/function shouldCacheResponse\(response\) \{\n(?:.*\n)*?\}/);
if (!match) {
  fail(
    'sw.js must define shouldCacheResponse(response). Cache a GET response only when that returns true. ' +
    'A cached 404, 500, or opaque response is served as the offline app on the next visit.'
  );
}

const shouldCacheResponse = vm.runInNewContext(`${match[0]}\nshouldCacheResponse;`, {});
const cases = [
  [{ ok: true, type: 'basic', status: 200 }, true],
  [{ ok: true, type: 'cors', status: 200 }, true],
  [{ ok: false, type: 'basic', status: 404 }, false],
  [{ ok: false, type: 'basic', status: 500 }, false],
  [{ ok: true, type: 'opaque', status: 0 }, false],
  [null, false],
  [undefined, false]
];

for (const [response, expected] of cases) {
  const actual = shouldCacheResponse(response);
  if (actual !== expected) {
    fail(
      `shouldCacheResponse(${JSON.stringify(response)}) returned ${actual}, expected ${expected}. ` +
      'Return true only for response.ok === true and response.type !== \'opaque\'.'
    );
  }
}

const put = 'caches.open(CACHE).then(c=>c.put(e.request,copy))';
const putAt = source.indexOf(put);
if (putAt < 0) {
  fail(`sw.js must store with ${put}, and only from inside if(shouldCacheResponse(r)){...}.`);
}
const before = source.slice(Math.max(0, putAt - 120), putAt);
if (!before.includes('if(shouldCacheResponse(r)){')) {
  fail(
    'The network response is stored unconditionally. Gate it: if(shouldCacheResponse(r)){const copy=r.clone();' +
    'caches.open(CACHE).then(c=>c.put(e.request,copy));} A cached error response becomes the offline app.'
  );
}

console.log('cache policy ok');
