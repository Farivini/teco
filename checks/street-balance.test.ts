import { test } from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import { LINE, RING as ring } from '../src/street/field.ts';
import { FIRM, sway } from '../src/street/nerve.ts';
import { deal, GRIP, Round, SHOOTER_RADIUS, SIZES, STAND, TUNING, type Tuning } from '../src/street/round.ts';

await RAPIER.init();
const start = { ...LINE, y: GRIP }, high = { ...LINE, y: GRIP + STAND.hand };
/** Primeiro teco da linha em `count` círculos sorteados, mirando uma das três mais próximas com erro de ~1,5°. Resultado em %. */
export function sample(power: number, count: number, tuning: Tuning = TUNING, up = false, firm = false) {
  let s = 11, out = 0, inside = 0, again = 0, count2 = 0;
  const random = () => (s = s * 16807 % 2147483647) / 2147483647, normal = () => Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random());
  for (let n = 0; n < count; n++) {
    const targets = deal(n + 1, 6, ring), from = up ? high : start, r = new Round(from, SHOOTER_RADIUS, targets, ring, tuning), t = [...targets].sort((a, b) => b.z - a.z)[Math.floor(random() * 3)];
    const near = Math.hypot(t.x - start.x, t.z - start.z) - 3; // de pé, a força é a distância, com erro de ~6 cm
    const force = up ? (near + normal() * 6 - STAND.near) / (STAND.far - STAND.near) : power, shake = firm ? 0 : sway(force, random() * 3, 1, up); // solta num instante qualquer do tremor
    r.fire(from, Math.atan2(t.x - start.x, start.z - t.z) + normal() * 1.5 * Math.PI / 180 + shake, force, up); while (r.running) r.step();
    const p = r.position(0), stayed = Math.hypot(p.x - ring.x, p.z - ring.z) <= ring.radius, took = r.remaining < 6;
    out += +took; inside += +stayed; again += +(took && !stayed); count2 += 6 - r.remaining; r.free();
  }
  const pct = (v: number) => Math.round(100 * v / count);
  return { tirou: pct(out), dentro: pct(inside), continua: pct(again), total: pct(count2) };
}

if (process.env.TUNE) { // varredura manual: TUNE='{"fast":5,"roll":1.4}' node --experimental-strip-types checks/street-balance.test.ts
  const t = { ...TUNING, ...JSON.parse(process.env.TUNE) }; console.log(process.env.TUNE, [.3, .5, .7, .85, 1].map(p => `${p * 100}%: ${Object.values(sample(p, 120, t)).join('/')}`).join('   '));
} else {
  test('a força média joga e a força total não é a melhor escolha', () => {
    const [weak, half, good, full] = [.3, .5, .7, 1].map(p => { const v = sample(p, 80); console.log(p, v); return v; });
    assert.ok(half.tirou >= 40 && half.tirou > weak.tirou, 'força média precisa tirar burquinha');
    assert.ok(good.tirou >= full.tirou + 10 && good.total >= full.total * 1.2, 'força total não pode compensar');
    assert.ok(good.dentro <= 40, 'jogadeira fica presa demais');
  });
  test('Mão Firme com tudo rende mais que o melhor teco comum', () => {
    const firm = sample(1, 80, { ...TUNING, ...FIRM }, false, true), best = sample(.7, 80); console.log({ firm, best });
    assert.ok(firm.total > best.total * 1.1 && firm.total < best.total * 1.8);
  });
  test('de pé erra mais da linha, e nem por isso fica preso no círculo', () => {
    const up = sample(0, 80, TUNING, true), low = sample(.7, 80); console.log({ up, low });
    assert.ok(up.tirou >= 28 && up.tirou < low.tirou && up.dentro <= 20);
  });
  test('sorteio: repetível, dentro do círculo, sem sobreposição e com poucas grandes', () => {
    assert.deepEqual(deal(5, 6, ring), deal(5, 6, ring)); const seen = SIZES.map(() => 0);
    for (let n = 0; n < 500; n++) {
      const list = deal(n, 6, ring);
      list.forEach((a, i) => { seen[SIZES.findIndex(z => z.radius === a.radius)]++; assert.ok(Math.hypot(a.x - ring.x, a.z - ring.z) + a.radius < ring.radius); list.slice(i + 1).forEach(b => assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > a.radius + b.radius)); });
    }
    const [small, common, large] = seen; assert.ok(common > small && small > large && large > 200); console.log({ small, common, large });
  });
}
