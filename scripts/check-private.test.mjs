import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scanText } from './check-private.mjs';

const rules = (hits) => hits.map((h) => h.rule);

test('public copy with the public address passes', () => {
  assert.deepEqual(
    scanText('Write to erik@erikhernal.com or see https://linkedin.com/in/erikhernal/ on 2026-08-24.'),
    [],
  );
});

test('fails on a US phone number in any common format', () => {
  for (const p of ['555-867-5309', '555.867.5309', '555 867 5309']) {
    assert.deepEqual(rules(scanText(`call ${p}`)), ['phone number'], p);
  }
});

test('fails on career-ops', () => {
  assert.deepEqual(rules(scanText('see career-ops/notes')), ['career-ops']);
});

test('fails on onrender', () => {
  assert.deepEqual(rules(scanText('host: something.onrender.internal')), ['onrender']);
});

test('fails on a URL containing webhook or /hook/', () => {
  assert.deepEqual(rules(scanText('POST https://example.net/webhook/abc')), ['hook URL']);
  assert.deepEqual(rules(scanText('POST https://example.net/api/hook/abc')), ['hook URL']);
});

test('the word webhook in prose is not a URL and passes', () => {
  assert.deepEqual(scanText('A workflow wrote every update through one webhook.'), []);
});

test('fails on an _API_KEY name', () => {
  assert.deepEqual(rules(scanText('const k = process.env.SOME_API_KEY;')), ['_API_KEY']);
});

test('fails on a Clay workspace link', () => {
  assert.deepEqual(rules(scanText('open app.clay.com/workspaces/1234')), ['app.clay.com/workspaces']);
});

test('fails on any email address other than the public one', () => {
  const hits = scanText('reply to someone@example.org');
  assert.deepEqual(rules(hits), ['email address']);
  assert.equal(hits[0].match, 'someone@example.org');
  assert.equal(hits[0].line, 1);
});
