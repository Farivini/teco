import { test } from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import { ARENA, curbPath, height, LINE, RING as ring, room, slope, solidStones, STONES } from '../src/street/field.ts';
import { deal, Round, SHOOTER_RADIUS, TUNING } from '../src/street/round.ts';

await RAPIER.init();
const start = { ...LINE, y: 4.4 };
/** Um alvo num canto afastado: sem alvos a rodada já começa encerrada. */
const idle = [{ x: 130, z: 10, radius: 1.5 }];
const run = (r: Round, each?: () => void) => { while (r.running) { r.step(); each?.(); } };

test('relevo: visível, suave, plano sob a mão e no meio-fio', () => {
  let low = 0, high = 0, steep = 0;
  for (let x = -165; x <= 165; x += 1) for (let z = -320; z <= 50; z += 1) { if (room(x, z) < 1) continue; const h = height(x, z), s = slope(x, z); low = Math.min(low, h); high = Math.max(high, h); steep = Math.max(steep, Math.hypot(s.x, s.z)); }
  console.log({ low: +low.toFixed(2), high: +high.toFixed(2), steep: +steep.toFixed(3) });
  assert.ok(high > 1.2 && low < -1.2); assert.ok(9.81 * steep * 5 / 7 < TUNING.roll * .8, 'burquinha parada desceria sozinha');
  for (const [x, z] of [[0, -21], [0, 0], [4, 10], [ARENA.halfX, -60], [0, ARENA.z - ARENA.halfZ]]) assert.ok(Math.abs(height(x, z)) < .02);
});
test('burquinha solta repousa na altura desenhada, em qualquer ponto', () => {
  const spots = [[-40, -90], [30, -110], [60, -40], [-70, -20], [10, -70], [-20, -240], [110, -200], [-120, -170]].filter(([x, z]) => solidStones.every(s => Math.hypot(s.x - x, s.z - z) > 6));
  assert.ok(spots.length >= 3);
  for (const [x, z] of spots) {
    const r = new Round(start, SHOOTER_RADIUS, idle, ring, { ...TUNING, slow: 0 }); assert.ok(r.fire({ x, y: height(x, z) + 4, z }, 0, 0)); run(r);
    const p = r.position(0); assert.ok(Math.abs(p.y - SHOOTER_RADIUS - height(p.x, p.z)) < .11, `${x},${z}: ${p.y - SHOOTER_RADIUS} em vez de ${height(p.x, p.z)}`); r.free();
  }
});
test('pedra desvia a jogadeira', () => {
  const s = [...solidStones].filter(s => room(s.x, s.z) > 40).sort((a, b) => b.size - a.size)[0], from = { x: s.x + .5, y: height(s.x, s.z + 14) + SHOOTER_RADIUS + .1, z: s.z + 14 };
  const r = new Round(start, SHOOTER_RADIUS, idle, ring); r.fire(from, 0, .3); let off = 0; run(r, () => { off = Math.max(off, Math.abs(r.position(0).x - from.x)); }); console.log({ pedra: +s.size.toFixed(2), desvio: +off.toFixed(1) });
  assert.ok(off > 2); r.free();
});
test('nada escapa: o meio-fio devolve qualquer teco, em toda direção', () => {
  const path = curbPath(); assert.ok(path.every(p => Math.abs(room(p.x, p.z)) < .01)); let back = 0;
  for (let i = 0; i < 48; i++) {
    const r = new Round(start, SHOOTER_RADIUS, i % 2 ? deal(i, 6, ring) : idle, ring), from = i % 3 ? start : { x: 0, y: height(0, -200) + 4.4, z: -200 }; r.fire(from, i / 48 * Math.PI * 2, 1); let near = Infinity;
    run(r, () => r.bodies.forEach((b, k) => { const p = r.position(k), e = room(p.x, p.z) - r.radius(k); if (k === 0) near = Math.min(near, e); assert.ok(b.isEnabled()); assert.ok(e > -.6, `escapou: ${i} ${k} ${e}`); }));
    const p = r.position(0); if (near < .5 && room(p.x, p.z) > 10) back++; r.free();
  }
  console.log({ voltaram: `${back}/48` }); assert.ok(back > 30);
});
test('pedras não atravessam o meio-fio', () => { for (const s of STONES) assert.ok(Math.abs(room(s.x, s.z)) > s.size); });
