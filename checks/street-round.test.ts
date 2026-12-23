import { test } from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import { height } from '../src/street/field.ts';
import { Round, SHOOTER_RADIUS as R, type Vec } from '../src/street/round.ts';

await RAPIER.init();
const start: Vec = { x: 0, y: 4.4, z: -21 }, ring = { x: 0, z: -65, radius: 28 };
const layout = [{ x: -2.5, z: -46, radius: 1.5 }, { x: -13, z: -52, radius: 1.1 }, { x: 10, z: -54, radius: 2.25 }, { x: -18, z: -70, radius: 1.5 }, { x: -6, z: -74, radius: 1.5 }, { x: 8, z: -70, radius: 1.1 }];
const play = (r: Round) => { let n = 0; while (r.running && n++ < 5000) r.step(); return n; };

test('o teco acerta o alvo mirado em qualquer força', () => {
  for (const power of [.1, .3, .5, .75, 1]) {
    const r = new Round(start, R, layout, ring), before = r.position(1);
    r.fire(start, r.aim(start), power); let moved = 0;
    while (r.running) { r.step(); const p = r.position(1); moved = Math.max(moved, Math.hypot(p.x - before.x, p.z - before.z)); }
    const hits = r.hits.filter(h => h.type === 'glass').length;
    console.log({ power, moved: +moved.toFixed(1), hits, saiu: r.count, ticks: r.ticks });
    assert.ok(hits > 0, `sem colisão a ${power}`); if (power === .3 || power === .5) assert.ok(moved > 4); // acima disso ela pode só raspar o topo e seguir
    assert.ok(!r.running); r.free();
  }
});
test('mesmo teco, mesmo resultado; alvo empurrado para fora conta', () => {
  const run = () => { const r = new Round(start, R, layout, ring); r.fire(start, .11, .93); play(r); const s = JSON.stringify([r.count, ...r.bodies.map((_, i) => r.position(i))]); r.free(); return s; };
  assert.equal(run(), run());
  const r = new Round(start, R, [{ x: 0, z: -84, radius: 1.5 }], ring); r.fire(start, 0, .6); play(r);
  assert.equal(r.count, 1); assert.equal(r.remaining, 0); assert.ok(r.touched.has(1)); r.free();
});
test('nada afunda no chão, em teco forte', () => {
  for (const angle of [-.3, -.1, 0, .1, .3]) {
    const r = new Round(start, R, layout, ring); r.fire(start, angle, .9);
    while (r.running) { r.step(); r.bodies.forEach((b, i) => { if (!b.isEnabled()) return; const p = r.position(i); assert.ok(p.y > height(p.x, p.z) + r.radius(i) - .12); }); }
    r.free();
  }
});
test('alvos parados não se mexem sozinhos', () => {
  const r = new Round(start, R, layout, ring); r.fire(start, .8, 0); play(r);
  layout.forEach((t, i) => { const p = r.position(i + 1); assert.ok(Math.hypot(p.x - t.x, p.z - t.z) < .01); }); r.free();
});
