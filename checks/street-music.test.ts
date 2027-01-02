import test from 'node:test';
import assert from 'node:assert/strict';
import { Banda, BLOCO, TAXA } from '../src/street/baile/funk.ts';
import { Fourier } from '../src/street/baile/rua.ts';

test('a transformada vai e volta sem perder o som', () => {
  const f = new Fourier(1024), re = Float64Array.from({ length: 1024 }, (_, i) => Math.sin(i * i)), im = new Float64Array(1024), antes = re.slice(); f.passa(re, im); f.passa(re, im, true);
  for (let i = 0; i < 1024; i++) assert.ok(Math.abs(re[i] - antes[i]) < 1e-10 && Math.abs(im[i]) < 1e-10);
});
test('o baile toca longe, audível, sem estouro e sem emenda entre os blocos', () => {
  for (const semente of [7, 2024]) {
    const banda = new Banda(semente); let soma = 0, n = 0, pico = 0, antes = 0, salto = 0, emenda = 0;
    for (let b = 0; b < 16; b++) { const [l, r] = banda.bloco(); assert.equal(l.length, BLOCO); for (let i = 0; i < BLOCO; i++) { assert.ok(Number.isFinite(l[i]) && Number.isFinite(r[i])); const d = Math.abs(l[i] - antes); if (i) salto = Math.max(salto, d); else if (b) emenda = Math.max(emenda, d); antes = l[i]; pico = Math.max(pico, Math.abs(l[i]), Math.abs(r[i])); soma += l[i] ** 2; n++; } }
    const db = 10 * Math.log10(soma / n); assert.ok(db > -30 && db < -20, `volume ${db.toFixed(1)} dB`); assert.ok(pico * .6 < .8, `pico ${pico}`); assert.ok(emenda <= salto, 'estalo entre blocos');
  }
});
test('mesma semente, mesma música; outra semente, outra música', () => {
  const [a, b, c] = [7, 7, 8].map(s => { const x = new Banda(s); x.bloco(); return x.bloco()[0]; }); assert.deepEqual(a, b); assert.notDeepEqual(a, c); assert.equal(TAXA, 24000);
});
test('funk: batida no passo de baile, sem buraco e com a caixa fora do tempo', t => {
  for (const semente of [7, 99]) {
    const b = new Banda(semente), x: number[] = []; for (let i = 0; i < 20; i++) x.push(...b.seco()); assert.ok(x.every(v => Math.abs(v) < 1));
    const janela = TAXA / 100, e = Array.from({ length: Math.floor(x.length / janela) }, (_, i) => { let s = 0; for (let j = 0; j < janela; j++) s += x[i * janela + j] ** 2; return Math.sqrt(s / janela); }), sobe = e.map((v, i) => Math.max(0, v - (e[i - 1] ?? 0)));
    for (let i = 0; i + 100 < e.length; i += 50) assert.ok(Math.max(...e.slice(i, i + 100)) > .1, `silêncio em ${i / 100} s`);
    // o passo que mais se repete nos primeiros compassos, entre 110 e 150 batidas por minuto
    const u = sobe.slice(0, 1400); let melhor = 0, bpm = 0; for (let q = 110; q <= 150; q += .5) { const atraso = 24000 / q; let s = 0; for (let i = 0; i + atraso + 1 < u.length; i++) { const k = i + atraso, f = Math.floor(k); s += u[i] * (u[f] * (1 - k + f) + u[f + 1] * (k - f)); } if (s > melhor) { melhor = s; bpm = q; } }
    t.diagnostic(`semente ${semente}: ${bpm} batidas por minuto`); assert.ok(bpm >= 124 && bpm <= 135, String(bpm));
  }
});
