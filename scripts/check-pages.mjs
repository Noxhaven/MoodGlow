import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function fail(message) {
  console.error(message);
  process.exit(1);
}

const problems = [];

const noJekyll = path.join(root, '.nojekyll');
if (!existsSync(noJekyll) || !statSync(noJekyll).isFile()) {
  problems.push(
    'Add an empty .nojekyll at the repo root. GitHub Pages runs Jekyll unless that file is present, and IPHONE_GITHUB_GUIDE.md already tells the upload to include it. Both uploads left it out.'
  );
}

const shellFiles = ['index.html', 'styles.css', 'app.js', 'sw.js', 'manifest.webmanifest'];
if (existsSync(path.join(root, 'settings.js'))) shellFiles.push('settings.js');

function flagRootAbsolute(file, text) {
  const patterns = [
    /(?:src|href)\s*=\s*["']\/(?!\/)/g,
    /url\(\s*["']?\/(?!\/)/g,
    /["']\/[A-Za-z0-9._-]/g
  ];
  for (const pattern of patterns) {
    if (pattern.test(text)) {
      problems.push(
        `${file} uses a root-absolute path. This PWA is published at a project subpath (https://<user>.github.io/moodglow/). ` +
        'A path like /styles.css resolves on the user site root and 404s. Use a relative path starting with ./.'
      );
      return;
    }
  }
  if (/["']https?:\/\//.test(text)) {
    problems.push(
      `${file} links to an absolute http(s) URL. Keep the shell local and relative so project-page hosting and the offline cache do not depend on another server.`
    );
  }
}

for (const file of shellFiles) {
  const full = path.join(root, file);
  if (!existsSync(full)) {
    problems.push(`Missing ${file}, which the GitHub Pages shell needs at the repository root.`);
    continue;
  }
  flagRootAbsolute(file, readFileSync(full, 'utf8'));
}

const htmlPath = path.join(root, 'index.html');
if (existsSync(htmlPath)) {
  const html = readFileSync(htmlPath, 'utf8');
  for (const match of html.matchAll(/(?:src|href)\s*=\s*"(\.\/[^"#?]*)"/g)) {
    const rel = match[1].slice(2);
    if (!rel) continue;
    if (!existsSync(path.join(root, rel))) {
      problems.push(`index.html references ${match[1]}, but that file is not in the repo. Project Pages will 404 it.`);
    }
  }
}

const manifestPath = path.join(root, 'manifest.webmanifest');
if (existsSync(manifestPath)) {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const values = [];
  (function walk(value) {
    if (typeof value === 'string') values.push(value);
    else if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === 'object') Object.values(value).forEach(walk);
  })(manifest);
  for (const value of values) {
    if (value.startsWith('/') && !value.startsWith('//')) {
      problems.push(
        `manifest.webmanifest has "${value}". Use a relative path starting with ./ so the manifest works from a project subpath.`
      );
    }
    if (value.startsWith('./') && value !== './' && !existsSync(path.join(root, value.slice(2)))) {
      problems.push(`manifest.webmanifest references ${value}, but that file is not in the repo.`);
    }
  }
}

const swPath = path.join(root, 'sw.js');
if (existsSync(swPath)) {
  const listed = [...readFileSync(swPath, 'utf8').matchAll(/const FILES\s*=\s*\[([\s\S]*?)\]/g)];
  const files = listed.length ? [...listed[0][1].matchAll(/'([^']*)'/g)].map((match) => match[1]) : [];
  for (const file of files) {
    if (file === './') continue;
    if (!file.startsWith('./') || file.includes('..')) {
      problems.push(`sw.js precache entry '${file}' must be a relative path like ./app.js. Root-absolute paths break GitHub project pages.`);
      continue;
    }
    if (!existsSync(path.join(root, file.slice(2)))) {
      problems.push(`sw.js precaches ${file}, but that file is not in the repo. addAll fails and the offline install never completes.`);
    }
  }
}

if (problems.length) fail(problems.join('\n'));
console.log('pages shell ok');
