import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Trail } from '../src/street/fx.ts';

/** Bolinha em linha reta a `speed` cm/s, desenhada a `fps` quadros por segundo; devolve o comprimento da fita. */
function roll(speed: number, fps: number, balls = 1) {
  const trail = new Trail(), color = new THREE.Color(0x1f9420), p = new THREE.Vector3();
  for (let i = 0; i < 20; i++) { trail.begin(1 / fps); for (let b = 0; b < balls; b++) trail.watch(b, p.set(b * 5, 1, -i * speed / fps), 1.5, color); trail.end(); }
  const at = trail.mesh.geometry.getAttribute('position'), z = Array.from({ length: Trail.KNOTS * 2 }, (_, i) => at.getZ(i));
  for (const name of ['position', 'way', 'look', 'tone']) assert.ok([...trail.mesh.geometry.getAttribute(name).array].every(Number.isFinite), name);
  return { trail, long: Math.max(...z) - Math.min(...z) };
}
test('rastro: só na bolinha rápida, e do mesmo tamanho em celular lento ou rápido', () => {
  assert.equal(roll(40, 60).trail.mesh.visible, false); const fast = roll(400, 60); assert.equal(fast.trail.mesh.visible, true);
  for (const fps of [20, 30, 60, 120]) assert.ok(Math.abs(roll(400, fps).long - 400 * Trail.SPAN) < 1, `${fps} quadros`);
  fast.trail.clear(); assert.equal(fast.trail.mesh.visible, false);
});
test('rastro: parada não deixa risco, e bolinha demais não estoura o limite', () => {
  const { trail } = roll(400, 60), p = new THREE.Vector3(0, 1, -130); for (let i = 0; i < 3; i++) { trail.begin(1 / 60); trail.watch(0, p, 1.5, new THREE.Color(1, 1, 1)); trail.end(); } assert.equal(trail.mesh.visible, false);
  assert.equal(roll(400, 60, 20).trail.mesh.geometry.drawRange.count, Trail.BALLS * (Trail.KNOTS - 1) * 6);
});
