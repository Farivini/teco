import assert from 'node:assert/strict';
import test from 'node:test';
import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import { LINE, RING, height } from '../src/street/field.ts';
import { Match } from '../src/street/match.ts';
import { deal, EFFECT, GRIP, Round, SHOOTER_RADIUS, type Effect, type Target } from '../src/street/round.ts';

await RAPIER.init();
const from = { ...LINE, y: GRIP }, far = [{ x: 120, z: 20, radius: 1.5 }], EFFECTS: Effect[] = ['reto', 'volta', 'esquerda', 'direita'];
function shoot(effect: Effect, power: number, targets: Target[] = far, angle = 0, start = from) {
  const r = new Round(start, SHOOTER_RADIUS, targets, RING); r.fire(start, angle, power, false, effect); let side = NaN;
  while (r.running) { r.step(); const p = r.position(0); if (Number.isNaN(side) && LINE.z - p.z >= 50) side = p.x - LINE.x; }
  const end = r.position(0), out = r.out.slice(1), touched = [...r.touched]; r.free(); return { end, side, out, touched };
}

test('a curva entorta para o lado escolhido, o mesmo tanto com qualquer força', () => {
  for (const power of [.4, .6, .8]) {
    const l = shoot('esquerda', power).side, r = shoot('direita', power).side, s = shoot('reto', power).side, arc = EFFECT.bend * 50 ** 2 / 2;
    assert.ok(Math.abs(r - s - arc) < .5, `direita ${r - s}, esperado ${arc}`); assert.ok(Math.abs(s - l - arc) < .5, `esquerda ${s - l}, esperado ${arc}`);
  }
});
test('a volta recua depois do choque; o reto não', () => {
  for (const power of [.4, .55, .7]) {
    const target = [{ x: LINE.x, z: -150, radius: 1.5 }], back = shoot('volta', power, target), straight = shoot('reto', power, target);
    assert.equal(back.touched.length, 1); assert.ok(back.end.z > -150 + 25, `parou em ${back.end.z}`); assert.ok(straight.end.z < -150 + 15, `reto parou em ${straight.end.z}`);
  }
});
test('contornar: com uma bolinha tapando o alvo, a curva tira bem mais que o reto', () => {
  const won = (curve: boolean) => { let n = 0; for (let i = 0; i < 60; i++) {
    const ring = deal(i + 1, 6, RING), t = ring[i % 6], d = Math.hypot(t.x - from.x, t.z - from.z), block = { x: from.x + (t.x - from.x) / 2, z: from.z + (t.z - from.z) / 2, radius: SHOOTER_RADIUS };
    const effect: Effect = curve ? i % 2 ? 'direita' : 'esquerda' : 'reto', angle = Math.atan2(t.x - from.x, from.z - t.z) - (curve ? i % 2 ? 1 : -1 : 0) * EFFECT.bend * d / 2 + (i % 5 - 2) * .012;
    n += +shoot(effect, .5, [...ring, block], angle).out.slice(0, 6).some(Boolean); } return n; };
  const curve = won(true), straight = won(false); assert.ok(curve > straight * 1.4, `curva ${curve}, reto ${straight}`);
});
test('nenhuma pegada, com nenhuma força, some com a jogadeira ou não para', () => {
  for (const effect of EFFECTS) for (const power of [.05, 1]) for (const standing of [false, true]) {
    const start = { ...LINE, y: height(LINE.x, LINE.z) + (standing ? 60 : GRIP) }, r = new Round(start, SHOOTER_RADIUS, deal(3, 6, RING), RING); r.fire(start, .1, power, standing, effect);
    let n = 0; while (r.running && n++ < 240 * 13) r.step(); const p = r.position(0); assert.ok(!r.running); assert.ok(p.y > height(p.x, p.z) - 1 && Math.abs(p.x) < 600 && Math.abs(p.z) < 900, `${effect} ${power}: ${JSON.stringify(p)}`); r.free();
  }
});
test('a pegada entra no registro e a partida se repete igual', () => {
  const run = (log?: Match['log']) => { const m = new Match(9, 3, RING); for (let i = 0; i < 8 && m.phase !== 'end'; i++) { const s = log?.[i], r = s ? m.fire(s.angle, s.power, s.firm, s.up, s.grip) : m.fire(-.03 + i * .01, .5, false, false, EFFECTS[i % 4]); while (r.running) r.step(); m.settle(); } return m; };
  const a = run(), b = run(a.log); assert.ok(a.log.some(s => s.grip === 'volta')); assert.ok(!('grip' in a.log[0])); assert.deepEqual(b.rest, a.rest); assert.deepEqual(b.inRing, a.inRing);
});
