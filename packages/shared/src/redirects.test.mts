import { test } from 'node:test';
import assert from 'node:assert/strict';
import { safeRedirectPath } from './redirects.ts';

// Each value would take the browser to another site (or run code); each is its own test.
const leaving: [string, string][] = [
  ['backslash ("\\" counts as "/")', '/\\evil.example'],
  ['backslash then slash', '/\\/evil.example'],
  ['tab (dropped from URLs)', '/\t/evil.example'],
  ['newline (dropped from URLs)', '/\n/evil.example'],
  ['protocol-relative', '//evil.example'],
  ['absolute URL', 'https://evil.example/login'],
  ['javascript: URL', 'javascript:alert(1)'],
  ['bare host', 'evil.example'],
];
for (const [name, value] of leaving) {
  test(`refused: ${name}`, () => {
    assert.equal(safeRedirectPath(value), null);
  });
}

test('empty or non-text values are refused', () => {
  assert.equal(safeRedirectPath(''), null);
  assert.equal(safeRedirectPath(null), null);
  assert.equal(safeRedirectPath(undefined), null);
  assert.equal(safeRedirectPath(42), null);
});

test('paths on the site are kept, with their query and fragment', () => {
  assert.equal(safeRedirectPath('/'), '/');
  assert.equal(safeRedirectPath('/courses/a'), '/courses/a');
  assert.equal(safeRedirectPath('/learn/x/y?tab=qa#notes'), '/learn/x/y?tab=qa#notes');
  // an encoded backslash stays an ordinary path segment on this site
  assert.equal(safeRedirectPath('/%5Cevil.example'), '/%5Cevil.example');
});
