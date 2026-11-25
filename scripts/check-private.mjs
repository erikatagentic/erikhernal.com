// Fails if anything private could ship: phone numbers, internal hosts, hook
// URLs, key names and secrets, private IPs, workspace links, or any email but
// the public one. Scans every file git knows about (tracked, plus new files not
// ignored), the built site in dist/, and the text inside every PDF.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, extname, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_EMAIL = 'erik@erikhernal.com';
const SKIP_EXT = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.avif', '.ico', '.woff', '.woff2', '.ttf', '.otf', '.eot']);
const SKIP_NAMES = new Set(['pnpm-lock.yaml']);
const SELF = new Set(['scripts/check-private.mjs', 'scripts/check-private.test.mjs']);

const PHONE = /(?<![\w+.])(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b(?![.:]?\d)/;
const URL_RE = /https?:\/\/[^\s"'<>`)]+/gi;
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
const PATTERNS = [
  ['career-ops', /career-ops/i],
  ['onrender', /onrender/i],
  ['onrender.com host', /[\w-]+\.onrender\.com\b/i],
  ['fly.dev host', /[\w-]+\.fly\.dev\b/i],
  ['Slack hook', /hooks\.slack\.com/i],
  ['n8n.cloud', /n8n\.cloud\b/i],
  ['n8n host', /\b(?:[\w-]+\.)*[\w-]*n8n[\w-]*\.(?!cloud\b)[a-z][\w-]*(?:\.[a-z][\w-]*)*\b/i],
  ['secret key', /\bsk-(?:[a-z]+[_-])?[A-Za-z0-9_-]{16,}/],
  ['key name', /\b[A-Za-z][A-Za-z0-9]*(?:_[A-Za-z0-9]+)*_(?:KEY|TOKEN|SECRET)\b/],
  ['private IP', /\b(?:10\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3})\.\d{1,3}\b(?!\.\d)/],
  ['localhost with port', /\b127\.0\.0\.1:\d+/],
  ['app.clay.com/workspaces', /app\.clay\.com\/workspaces/i],
  ['obfuscated email', /[\w.+-]+\s*[[(]\s*at\s*[\])]\s*[\w-]+(?:\s*(?:\.|[[(]\s*dot\s*[\])])\s*[\w-]+)+/i],
];

// Pure scan: returns [{ line, rule, match }] for one block of text.
export function scanText(text) {
  const hits = [];
  text.split('\n').forEach((lineText, i) => {
    const line = i + 1;
    const phone = lineText.match(PHONE);
    if (phone) hits.push({ line, rule: 'phone number', match: phone[0] });
    for (const [rule, re] of PATTERNS) {
      const m = lineText.match(re);
      if (m) hits.push({ line, rule, match: m[0] });
    }
    for (const url of lineText.match(URL_RE) ?? []) {
      if (/webhook|\/hook\//i.test(url)) hits.push({ line, rule: 'hook URL', match: url });
    }
    for (const email of lineText.match(EMAIL_RE) ?? []) {
      if (email.toLowerCase() !== PUBLIC_EMAIL) hits.push({ line, rule: 'email address', match: email });
    }
  });
  return hits;
}

// Pure filter: should this repo-relative path be scanned at all?
export function shouldScan(path) {
  const rel = path.split('\\').join('/');
  if (SELF.has(rel)) return false;
  if (SKIP_NAMES.has(basename(rel))) return false;
  return !SKIP_EXT.has(extname(rel).toLowerCase());
}

// Text of a PDF via pdftotext. Throws with a clear message if it can't, so the
// check fails closed instead of skipping the file.
export function pdfText(file) {
  try {
    return execFileSync('pdftotext', ['-q', file, '-'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  } catch (err) {
    const why = err.code === 'ENOENT' ? 'pdftotext is not installed (install poppler-utils)' : `pdftotext failed: ${err.message}`;
    throw new Error(`Can't read ${file}: ${why}. Failing closed.`);
  }
}

function gitFiles(root) {
  const out = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  return out.split('\0').filter(Boolean);
}

function walk(dir) {
  let files = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) files = files.concat(walk(full));
    else files.push(full);
  }
  return files;
}

export function filesToScan(root = ROOT) {
  const rels = new Set(gitFiles(root));
  const dist = join(root, 'dist');
  if (existsSync(dist)) for (const f of walk(dist)) rels.add(relative(root, f).split('\\').join('/'));
  return [...rels].filter((rel) => shouldScan(rel) && existsSync(join(root, rel))).sort();
}

function main() {
  let files;
  try {
    files = filesToScan();
  } catch (err) {
    console.log(`Can't list files with git ls-files: ${err.message}`);
    process.exit(1);
  }
  let count = 0;
  for (const rel of files) {
    const full = join(ROOT, rel);
    let text;
    try {
      text = extname(rel).toLowerCase() === '.pdf' ? pdfText(full) : readFileSync(full, 'utf8');
    } catch (err) {
      console.log(err.message);
      process.exit(1);
    }
    for (const hit of scanText(text)) {
      count += 1;
      console.log(`${rel}:${hit.line}  ${hit.rule}: ${hit.match}`);
    }
  }
  console.log(`${files.length} files scanned, ${count} private hits`);
  process.exit(count ? 1 : 0);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
