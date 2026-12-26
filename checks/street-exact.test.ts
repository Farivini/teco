import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sin, cos, atan2, asin, hypot } from '../src/street/exact.ts';
test('as contas da física não dependem da trigonometria do motor JS', () => {
  for (const name of ['match', 'round', 'field']) {
    const source = readFileSync(new URL(`../src/street/${name}.ts`, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /Math\.(?:sin|cos|atan2|asin|hypot|pow)\b|\*\*\s*(?:3\b|\.25\b)/, name);
  }
  for (let n = -100; n <= 100; n++) {
    const a = n / 10, b = n / 100;
    assert.ok(Math.abs(sin(a) - Math.sin(a)) < 1e-12);
    assert.ok(Math.abs(cos(a) - Math.cos(a)) < 1e-12);
    assert.ok(Math.abs(asin(b) - Math.asin(b)) < 1e-12);
    assert.ok(Math.abs(atan2(a, .5) - Math.atan2(a, .5)) < 1e-12);
    assert.ok(Math.abs(hypot(a, b) - Math.hypot(a, b)) < 1e-12);
  }
});
