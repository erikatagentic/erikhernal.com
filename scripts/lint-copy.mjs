// Copy lint for every visible string on the site.
// Fails on em or en dashes, exclamation marks and whole-word banned words.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIRS = ['src/content', 'src/pages', 'src/components', 'src/layouts'];
const EXTS = new Set(['.astro', '.md', '.mdx', '.html']);

// Swap a matched span for blank lines so issue line numbers still point at the source.
const blank = (match) => match.replace(/[^\n]/g, '');

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Removes what never reaches the page as copy: the frontmatter code fence,
// script and style blocks, and {expressions} (nested braces included).
export function stripAstro(source) {
  let text = source.replace(/^---\r?\n[\s\S]*?\r?\n---(?=\r?\n|$)/, blank);
  text = text.replace(/<!--[\s\S]*?-->/g, blank);
  text = text.replace(/<script\b[\s\S]*?<\/script>/gi, blank);
  text = text.replace(/<style\b[\s\S]*?<\/style>/gi, blank);

  let out = '';
  let depth = 0;
  for (const ch of text) {
    if (ch === '{') {
      depth += 1;
      continue;
    }
    if (ch === '}' && depth > 0) {
      depth -= 1;
      continue;
    }
    if (depth > 0) {
      if (ch === '\n') out += '\n';
      continue;
    }
    out += ch;
  }
  return out;
}

// Pure check: returns [{ line, rule, match }] for one block of text.
export function lintText(text, words = []) {
  const cleaned = text
    .replace(/<!--[\s\S]*?-->/g, blank)
    .replace(/<!doctype\b[^>]*>/gi, blank);
  const wordRes = words
    .filter(Boolean)
    .map((w) => ({ word: w, re: new RegExp(`(?<![A-Za-z0-9-])${escapeRe(w)}(?![A-Za-z0-9-])`, 'i') }));
  const issues = [];
  cleaned.split('\n').forEach((lineText, i) => {
    const line = i + 1;
    if (lineText.includes('—')) issues.push({ line, rule: 'em dash', match: '—' });
    if (lineText.includes('–')) issues.push({ line, rule: 'en dash', match: '–' });
    if (lineText.includes('!')) issues.push({ line, rule: 'exclamation mark', match: '!' });
    for (const { word, re } of wordRes) {
      if (re.test(lineText)) issues.push({ line, rule: 'banned word', match: word });
    }
  });
  return issues;
}

export function lintFile(path, source, words) {
  const text = extname(path) === '.astro' ? stripAstro(source) : source;
  return lintText(text, words);
}

function walk(dir) {
  let files = [];
  let names = [];
  try {
    names = readdirSync(dir);
  } catch {
    return files;
  }
  for (const name of names) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) files = files.concat(walk(full));
    else if (EXTS.has(extname(name))) files.push(full);
  }
  return files;
}

export function loadWords(path = join(ROOT, 'scripts/banned-words.json')) {
  const data = JSON.parse(readFileSync(path, 'utf8'));
  return [...(data.words ?? []), ...(data.phrases ?? [])];
}

function main() {
  const words = loadWords();
  const files = DIRS.flatMap((d) => walk(join(ROOT, d)));
  let withIssues = 0;
  for (const file of files) {
    const issues = lintFile(file, readFileSync(file, 'utf8'), words);
    if (issues.length) {
      withIssues += 1;
      for (const issue of issues) {
        console.log(`${relative(ROOT, file)}:${issue.line}  ${issue.rule}: ${issue.match}`);
      }
    }
  }
  console.log(`${files.length} files checked, ${withIssues} with issues`);
  process.exit(withIssues ? 1 : 0);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
