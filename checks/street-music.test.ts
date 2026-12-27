import test from 'node:test';
import assert from 'node:assert/strict';
import { Banda, BLOCO, TAXA } from '../src/street/roda/banda.ts';
import { Fourier } from '../src/street/roda/bar.ts';

test('a transformada vai e volta sem perder o som', () => {
  const f = new Fourier(1024), re = Float64Array.from({ length: 1024 }, (_, i) => Math.sin(i * i)), im = new Float64Array(1024), antes = re.slice(); f.passa(re, im); f.passa(re, im, true);
  for (let i = 0; i < 1024; i++) assert.ok(Math.abs(re[i] - antes[i]) < 1e-10 && Math.abs(im[i]) < 1e-10);
});
test('a roda toca longe, audível, sem estouro e sem emenda entre os blocos', () => {
  for (const semente of [7, 2024]) {
    const banda = new Banda(semente); let soma = 0, n = 0, pico = 0, antes = 0, salto = 0, emenda = 0;
    for (let b = 0; b < 16; b++) { const [l, r] = banda.bloco(); assert.equal(l.length, BLOCO); for (let i = 0; i < BLOCO; i++) { assert.ok(Number.isFinite(l[i]) && Number.isFinite(r[i])); const d = Math.abs(l[i] - antes); if (i) salto = Math.max(salto, d); else if (b) emenda = Math.max(emenda, d); antes = l[i]; pico = Math.max(pico, Math.abs(l[i]), Math.abs(r[i])); soma += l[i] ** 2; n++; } }
    const db = 10 * Math.log10(soma / n); assert.ok(db > -30 && db < -20, `volume ${db.toFixed(1)} dB`); assert.ok(pico * .6 < .8, `pico ${pico}`); assert.ok(emenda <= salto, 'estalo entre blocos');
  }
});
test('mesma semente, mesma música; outra semente, outra música', () => {
  const [a, b, c] = [7, 7, 8].map(s => { const x = new Banda(s); x.bloco(); return x.bloco()[0]; }); assert.deepEqual(a, b); assert.notDeepEqual(a, c); assert.equal(TAXA, 24000);
});
