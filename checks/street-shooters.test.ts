import { test } from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import { LINE, RING as ring } from '../src/street/field.ts';
import { AID, Match } from '../src/street/match.ts';
import { deal, dice, GRIP, Round, SHOOTER_RADIUS, TUNING, type Effect } from '../src/street/round.ts';
import { ATTRIBUTES, bodyOf, density, note, SHOOTERS, shooterOf } from '../src/street/shooters.ts';

await RAPIER.init();
const from = { ...LINE, y: GRIP }, far = [{ x: 120, z: 20, radius: 1.5 }], even = { pancada: 80, embalo: 80, efeito: 80, firmeza: 80 };
/** Um teco com o corpo que a cartinha pede. */
function shoot(card: Partial<typeof even>, power: number, targets = far, effect: Effect = 'reto', radius = 1.5) {
  const b = bodyOf({ ...even, ...card }, radius), r = new Round(from, radius, targets, ring, { ...TUNING, heavy: density(b), glide: b.glide, effect: b.effect }); r.fire(from, 0, power, false, effect);
  let side = 0; while (r.running) { r.step(); const p = r.position(0); if (!side && LINE.z - p.z >= 50) side = p.x; } const all = r.bodies.map((_, i) => r.position(i)); r.free(); return { me: all[0], hit: all[1], side };
}

test('todas têm a mesma nota, e ela é a conta que a tela explica', () => {
  assert.ok(SHOOTERS.length >= 6 && new Set(SHOOTERS.map(s => s.id)).size === SHOOTERS.length);
  for (const s of SHOOTERS) { const weight = ATTRIBUTES.reduce((n, a) => n + a.weight, 0); assert.equal(ATTRIBUTES.reduce((n, a) => n + s.card[a.id] * a.weight, 0) / weight, 80, s.name); assert.equal(note(s), 80); for (const a of ATTRIBUTES) assert.ok(s.card[a.id] > 50 && s.card[a.id] < 100); }
});
test('a tradicional é a bolinha de sempre: sem escolha, a partida é a mesma de antes', () => {
  assert.deepEqual(shooterOf().body, { radius: SHOOTER_RADIUS, mass: 1, glide: 1, effect: 1, sway: 1 }); assert.equal(density(shooterOf().body), 1); assert.deepEqual(new Match(1, 3, ring).kit, ['tradicional', 'tradicional']);
});
test('cada número da cartinha muda alguma coisa de verdade', () => {
  const rolls = [70, 80, 94].map(embalo => -shoot({ embalo }, .32).me.z); assert.ok(rolls[0] < rolls[1] - 15 && rolls[1] < rolls[2] - 15, `embalo: ${rolls}`);
  const target = [{ x: LINE.x, z: -60, radius: 1.5 }], pushed = [70, 80, 94].map(pancada => -shoot({ pancada }, .4, target).hit.z); assert.ok(pushed[0] < pushed[1] && pushed[1] < pushed[2], `pancada: ${pushed}`);
  const bent = [66, 80, 94].map(efeito => shoot({ efeito }, .5, far, 'direita').side - shoot({ efeito }, .5).side); assert.ok(bent[0] < bent[1] * .7 && bent[2] > bent[1] * 1.5, `curva: ${bent}`);
  const near = [{ x: LINE.x, z: -150, radius: 1.5 }], back = [66, 94].map(efeito => shoot({ efeito }, .5, near, 'volta').me.z); assert.ok(back[1] > back[0] + 15, `volta: ${back}`);
  assert.ok(bodyOf({ ...even, firmeza: 94 }, 1.5).sway < .5 && bodyOf({ ...even, firmeza: 72 }, 1.5).sway > 1.3);
  console.log({ rolls, pushed, bent, back });
});
test('partida com jogadeiras diferentes: refeita igual por semente, aposta, escolhas e tecos', () => {
  const kit = ['burcao', 'acinho'] as const, a = new Match(77, 3, ring, 2, AID, [...kit]), random = dice(5), effects: Effect[] = ['reto', 'volta', 'esquerda', 'direita'];
  for (let i = 0; i < 24 && a.phase !== 'end'; i++) { const s = a.spot(), t = a.inRing[Math.floor(random() * a.inRing.length)], r = a.fire(Math.atan2(t.x - s.x, s.z - t.z) + (random() - .5) * .04, .55, false, false, effects[i % 4]); assert.equal(r.radii[0], shooterOf(kit[a.who]).radius); while (r.running) r.step(); a.settle(); }
  const again = (list: typeof a.kit) => { const b = new Match(a.seed, a.stake, ring, 2, AID, list); for (const s of a.log) { const r = b.replay(s); while (r.running) r.step(); b.settle(); } return JSON.stringify([b.marbles, b.rest]); };
  assert.equal(again(JSON.parse(JSON.stringify(a.kit))), JSON.stringify([a.marbles, a.rest])); assert.notEqual(again([]), JSON.stringify([a.marbles, a.rest]));
});
test('com nenhuma jogadeira a força total é a melhor escolha', () => {
  for (const s of SHOOTERS) {
    const rate = (power: number) => { const random = dice(9); let out = 0; for (let n = 0; n < 60; n++) { const targets = deal(n + 1, 6, ring), t = [...targets].sort((a, b) => b.z - a.z)[n % 3], b = s.body, r = new Round(from, b.radius, targets, ring, { ...TUNING, heavy: density(b), glide: b.glide, effect: b.effect });
      r.fire(from, Math.atan2(t.x - from.x, from.z - t.z) + (random() + random() + random() - 1.5) * .05 + (power > .9 ? (random() - .5) * .06 * b.sway : 0), power); while (r.running) r.step(); const p = r.position(0); out += +(r.remaining < 6 && Math.hypot(p.x - ring.x, p.z - ring.z) > ring.radius); r.free(); } return out; };
    const half = rate(.6), full = rate(1); console.log(s.name, { medio: half, total: full }); assert.ok(half >= full, `${s.name}: ${half} com 60%, ${full} com tudo`);
  }
});
