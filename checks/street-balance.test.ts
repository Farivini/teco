import { test } from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import { deal, Round, SHOOTER_RADIUS, SIZES, TUNING, type Tuning } from '../src/street/round.ts';

await RAPIER.init();
const start = { x: -1.2, y: 4.4, z: -21 }, ring = { x: -1.2, z: -65, radius: 28 };
/** Primeiro teco da linha em `count` círculos sorteados, mirando uma das três mais próximas com erro de ~1,5°. Resultado em %. */
export function sample(power: number, count: number, tuning: Tuning = TUNING) {
  let s = 11, out = 0, inside = 0, again = 0, lost = 0;
  const random = () => (s = s * 16807 % 2147483647) / 2147483647, normal = () => Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random());
  for (let n = 0; n < count; n++) {
    const targets = deal(n + 1, 6, ring), r = new Round(start, SHOOTER_RADIUS, targets, ring, tuning), t = [...targets].sort((a, b) => b.z - a.z)[Math.floor(random() * 3)];
    r.fire(start, Math.atan2(t.x - start.x, start.z - t.z) + normal() * 1.5 * Math.PI / 180, power); while (r.running) r.step();
    const p = r.position(0), on = r.bodies[0].isEnabled(), stayed = on && Math.hypot(p.x - ring.x, p.z - ring.z) <= ring.radius, took = r.remaining < 6;
    out += +took; inside += +stayed; again += +(took && !stayed); lost += +!on; r.free();
  }
  const pct = (v: number) => Math.round(100 * v / count);
  return { tirou: pct(out), dentro: pct(inside), continua: pct(again), sumiu: pct(lost) };
}

if (process.env.TUNE) { // varredura manual: TUNE='{"fast":5,"roll":1.4}' node --experimental-strip-types checks/street-balance.test.ts
  const t = { ...TUNING, ...JSON.parse(process.env.TUNE) }; console.log(process.env.TUNE, [.3, .5, .7, .85, 1].map(p => `${p * 100}%: ${Object.values(sample(p, 120, t)).join('/')}`).join('   '));
} else {
  test('a força média joga e a força total não é a melhor escolha', () => {
    const [weak, half, good, full] = [.2, .5, .75, 1].map(p => { const v = sample(p, 100); console.log(p, v); return v; });
    assert.ok(half.tirou >= 40 && half.tirou > weak.tirou, 'força média precisa tirar burquinha');
    assert.ok(good.tirou >= full.tirou - 3, 'força total não pode tirar mais que 75%');
    assert.ok(good.dentro <= 40, 'jogadeira fica presa demais'); assert.ok(full.sumiu >= good.sumiu + 15, 'exagerar precisa custar posição');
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
