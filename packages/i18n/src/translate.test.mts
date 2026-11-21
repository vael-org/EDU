import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { translate } from './translate.ts';

const load = (f: string) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
const nl = load('./nl.json');
const en = load('./en.json');

test('a count of one uses the singular form', () => {
  assert.equal(translate(nl, 'cart.items', { count: 1 }), '1 cursus in je winkelwagen');
  assert.equal(translate(nl, 'cart.items', { count: 2 }), '2 cursussen in je winkelwagen');
  assert.equal(translate(en, 'cart.items', { count: 1 }), '1 course in cart');
  assert.equal(translate(nl, 'course.students', { count: 1 }), '1 cursist');
  assert.equal(translate(nl, 'catalog.results', { count: 1 }), '1 cursus');
});

test('a count already formatted as text ("1") still uses the singular form', () => {
  assert.equal(translate(nl, 'course.ratings', { count: '1' }), '1 beoordeling');
  assert.equal(translate(nl, 'course.students', { count: '1' }), '1 cursist');
  assert.equal(translate(nl, 'course.students', { count: '1.234' }), '1.234 cursisten');
});

test('chapter and lesson counts on a course page have a singular form', () => {
  const meta = (dict: typeof nl, sections: number, lessons: number) =>
    translate(dict, 'course.contentMeta', {
      sections: translate(dict, 'course.sectionCount', { count: sections }),
      lessons: translate(dict, 'course.lessonCount', { count: lessons }),
      duration: '5m',
    });
  assert.equal(meta(nl, 1, 1), '1 hoofdstuk · 1 les · 5m in totaal');
  assert.equal(meta(nl, 3, 9), '3 hoofdstukken · 9 lessen · 5m in totaal');
  assert.equal(meta(en, 1, 1), '1 section · 1 lesson · 5m total');
});

test('a count of zero uses the plural form', () => {
  assert.equal(translate(nl, 'cart.items', { count: 0 }), '0 cursussen in je winkelwagen');
});

test('unknown keys come back as the key; keys without a singular form still interpolate', () => {
  assert.equal(translate(nl, 'nope.missing'), 'nope.missing');
  assert.equal(translate(nl, 'auth.otpSentTo', { destination: 'x@y.nl' }), 'We hebben een code van 6 cijfers gestuurd naar x@y.nl');
});
