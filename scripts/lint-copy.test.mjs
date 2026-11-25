import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lintText, stripAstro, lintFile } from './lint-copy.mjs';

const WORDS = ['leverage', 'cutting-edge', 'deep dive'];
const rules = (issues) => issues.map((i) => i.rule);

test('clean copy passes', () => {
  assert.deepEqual(lintText("I write the message, then I check it. It's plain.", WORDS), []);
});

test('fails on an em dash', () => {
  assert.deepEqual(rules(lintText('one thing — another', WORDS)), ['em dash']);
});

test('fails on an en dash', () => {
  assert.deepEqual(rules(lintText('2019 – 2026', WORDS)), ['en dash']);
});

test('fails on an exclamation mark', () => {
  assert.deepEqual(rules(lintText('Great news!', WORDS)), ['exclamation mark']);
});

test('fails on a whole-word banned word, any case, with the line number', () => {
  const issues = lintText('fine\nWe Leverage data', WORDS);
  assert.equal(issues.length, 1);
  assert.equal(issues[0].rule, 'banned word');
  assert.equal(issues[0].match, 'leverage');
  assert.equal(issues[0].line, 2);
});

test('banned words match whole words only', () => {
  assert.deepEqual(lintText('leveraged leverages releverage', WORDS), []);
});

test('hyphenated words and phrases from the list are caught', () => {
  assert.deepEqual(rules(lintText('a cutting-edge tool', WORDS)), ['banned word']);
  assert.deepEqual(rules(lintText('a deep dive here', WORDS)), ['banned word']);
});

test('ignores the doctype and HTML comments', () => {
  assert.deepEqual(lintText('<!doctype html>\n<!-- note! — -->\n<p>Hi</p>', WORDS), []);
});

test('stripAstro drops frontmatter, scripts, styles and expressions but keeps line numbers', () => {
  const src = [
    '---',
    "const x = a !== b ? 'leverage' : '';",
    '---',
    '<script>if (!x) {}</script>',
    '<style>a::after { content: "!"; }</style>',
    '<p>{x ? "Wow!" : { nested: "—" }.nested} Plain copy</p>',
    '<p>Bad!</p>',
  ].join('\n');
  const stripped = stripAstro(src);
  assert.ok(!stripped.includes('leverage'));
  assert.ok(stripped.includes('Plain copy'));
  const issues = lintFile('x.astro', src, WORDS);
  assert.deepEqual(issues, [{ line: 7, rule: 'exclamation mark', match: '!' }]);
});
