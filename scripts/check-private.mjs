// Fails if anything private could ship: phone numbers, internal hosts,
// hook URLs, key names, workspace links, or any address but the public one.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, extname, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_EMAIL = 'erik@erikhernal.com';
const BINARY = new Set(['.pdf', '.jpg', '.jpeg', '.png', '.ico', '.woff', '.woff2', '.gif', '.webp', '.avif']);
const SELF = new Set(['check-private.mjs', 'check-private.test.mjs']);

const PHONE = /\b\d{3}[-. ]\d{3}[-. ]\d{4}\b/;
const URL_RE = /https?:\/\/[^\s"'<>`)]+/gi;
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
const LITERALS = [
  ['career-ops', /career-ops/i],
  ['onrender', /onrender/i],
  ['_API_KEY', /_API_KEY/],
  ['app.clay.com/workspaces', /app\.clay\.com\/workspaces/i],
];

// Pure scan: returns [{ line, rule, match }] for one block of text.
export function scanText(text) {
  const hits = [];
  text.split('\n').forEach((lineText, i) => {
    const line = i + 1;
    const phone = lineText.match(PHONE);
    if (phone) hits.push({ line, rule: 'phone number', match: phone[0] });
    for (const [rule, re] of LITERALS) {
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

function walk(dir, skipSelf) {
  let files = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      files = files.concat(walk(full, skipSelf));
    } else if (!BINARY.has(extname(name).toLowerCase()) && !(skipSelf && SELF.has(basename(name)))) {
      files.push(full);
    }
  }
  return files;
}

export function filesToScan(root = ROOT) {
  const files = [];
  for (const dir of ['src', 'public', 'scripts', 'dist']) {
    const full = join(root, dir);
    if (existsSync(full)) files.push(...walk(full, dir === 'scripts'));
  }
  return files;
}

function main() {
  const files = filesToScan();
  let count = 0;
  for (const file of files) {
    for (const hit of scanText(readFileSync(file, 'utf8'))) {
      count += 1;
      console.log(`${relative(ROOT, file)}:${hit.line}  ${hit.rule}: ${hit.match}`);
    }
  }
  console.log(`${files.length} files scanned, ${count} private hits`);
  process.exit(count ? 1 : 0);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
