import { test } from 'node:test';
import assert from 'node:assert/strict';
import { maskIdentifier, normalizePhone, parseIdentifier } from './identifiers.ts';

test('Dutch local numbers normalize to E.164', () => {
  assert.equal(normalizePhone('0612345678'), '+31612345678');
  assert.equal(normalizePhone('06 12345678'), '+31612345678');
  assert.equal(normalizePhone('06-1234-5678'), '+31612345678');
  assert.equal(normalizePhone('+31 6 12345678'), '+31612345678');
});

test('international numbers keep their country code', () => {
  assert.equal(normalizePhone('+66812345678'), '+66812345678');
});

test('invalid phone numbers are rejected', () => {
  assert.equal(normalizePhone('12'), null);
  assert.equal(normalizePhone('abc'), null);
});

test('parseIdentifier detects email vs phone and lowercases email', () => {
  assert.deepEqual(parseIdentifier('  Alice@Example.COM '), { type: 'email', value: 'alice@example.com' });
  assert.deepEqual(parseIdentifier('0612345678'), { type: 'phone', value: '+31612345678' });
  assert.equal(parseIdentifier('not-an-email@'), null);
});

test('maskIdentifier hides most characters', () => {
  assert.equal(maskIdentifier({ type: 'email', value: 'alice@example.com' }), 'a***e@example.com');
  assert.equal(maskIdentifier({ type: 'phone', value: '+31612345678' }), '+31612****78');
});
