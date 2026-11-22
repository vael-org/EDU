import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const load = (f: string) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
const keys = (o: Record<string, unknown>, prefix = ''): string[] =>
  Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? keys(v as Record<string, unknown>, `${prefix}${k}.`) : [`${prefix}${k}`]));

test('the mobile app section has the same keys in Dutch and English, none empty', () => {
  const nl = load('./nl.json').app;
  const en = load('./en.json').app;
  assert.ok(nl && en, 'both catalogs have an "app" section');
  assert.deepEqual(keys(en).sort(), keys(nl).sort());
  for (const k of keys(nl)) {
    const value = k.split('.').reduce((o: Record<string, unknown>, p) => o[p] as Record<string, unknown>, nl) as unknown as string;
    assert.ok(typeof value === 'string' && value.trim().length > 0, `nl app.${k} is empty`);
  }
});
