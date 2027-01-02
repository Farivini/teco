import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import { CURB, height, RING, room } from '../src/street/field.ts';
import { createProps, PLACES } from '../src/street/props.ts';
import { GRIP, Round, SHOOTER_RADIUS } from '../src/street/round.ts';
import { punch, Spark, spring } from '../src/street/fx.ts';

await RAPIER.init();
test('rua: nada do que enfeita a calçada entra na área de jogo', () => {
  assert.ok(PLACES.length > 20); for (const { x, z, reach } of PLACES) assert.ok(room(x, z) < -CURB.width - Math.min(reach, 20), `coisa em ${x}, ${z}`);
});
test('rua: uma malha por lado, leve e sem número inválido', t => {
  const before = performance.now(), group = createProps(), took = performance.now() - before; let triangles = 0;
  assert.equal(group.children.length, 2); for (const m of group.children as THREE.Mesh[]) { const g = m.geometry; for (const n of ['position', 'normal', 'color']) assert.ok([...g.getAttribute(n).array].every(Number.isFinite), n); triangles += g.getAttribute('position').count / 3; g.computeBoundingBox(); assert.ok(g.boundingBox!.min.y > CURB.height - 2, 'nada enterrado'); }
  t.diagnostic(`${triangles} triângulos, ${took.toFixed(0)} ms`); assert.ok(triangles < 40_000);
});
test('batida: força cresce com a velocidade e toque leve não faz nada', () => {
  assert.equal(punch(.3), 0); assert.ok(punch(1) < punch(2)); assert.equal(punch(9), 1); assert.equal(spring(0), 0); assert.ok(Math.abs(spring(.85)) < .01); assert.equal(spring(2), 0);
});
test('batida: a faísca sai entre as duas bolinhas encostadas e apaga sozinha', () => {
  const ball = (x: number, z: number, v = 0, r = 1.2) => ({ p: new THREE.Vector3(x, r, z), r, v, tint: new THREE.Color(1, 0, 0) }), balls = [ball(0, 0), ball(30, 0), ball(32.5, 0)];
  const hit = Spark.touch(balls)!; assert.ok(Math.abs(hit.p.x - 31.25) < .01); assert.equal(Spark.touch([ball(0, 0), ball(40, 0)]), undefined);
  const pile = Spark.touch([ball(0, 0), ball(2.4, 0), ball(6, 0, 2), ball(9, 0, 1)])!; assert.ok(Math.abs(pile.p.x - 7.5) < .01, 'no bolo, vale o par que se mexe');
  const spark = new Spark(); spark.glass(balls, 0); assert.equal(spark.mesh.visible, false); for (let i = 0; i < 20; i++) { spark.glass(balls, 1); spark.out(balls[0]); }
  assert.equal(spark.tick(.016), true); for (const n of ['at', 'dir', 'ink']) assert.ok([...spark.mesh.geometry.getAttribute(n).array].every(Number.isFinite), n);
  for (let i = 0; i < 60; i++) spark.tick(.016); assert.equal(spark.mesh.visible, false); assert.equal(spark.tick(.016), false);
});
test('batida: no passo do choque a faísca acha a jogadeira e quem ela acertou, mesmo em teco forte', t => {
  let hits = 0, late = 0;
  for (let n = 0; n < 24; n++) {
    const radius = [1.1, 1.6, 2.2][n % 3], far = 40 + 9 * (n % 5), from = { x: 0, y: height(0, -40) + GRIP, z: -40 }, targets = [{ x: 0, z: -40 - far, radius }, { x: 14, z: -40 - far, radius: 1.5 }, { x: 16.9, z: -40 - far, radius: 1.5 }];
    const r = new Round(from, SHOOTER_RADIUS, targets, RING), seen = () => r.radii.map((rad, i) => { const p = r.position(i); return { p: new THREE.Vector3(p.x, p.y, p.z), r: rad, v: r.speed(i), tint: new THREE.Color(i, 0, 0) }; });
    r.fire(from, 0, .7 + .3 * (n % 4) / 3);
    while (r.running) { const had = r.hits.length; r.step(); const h = r.hits.slice(had).find(h => h.type === 'glass'); if (!h) continue;
      const hit = Spark.touch(seen()); assert.ok(hit, `teco ${n}: choque a ${h.speed.toFixed(1)} m/s sem faísca`); assert.deepEqual([hit.a.tint.r, hit.b.tint.r], [0, 1], `teco ${n}: par errado`); hits++;
      for (let i = 0; i < 12; i++) r.step(); const after = Spark.touch(seen()); if (!after || after.a.tint.r !== 0 || after.b.tint.r !== 1) late++; break; }
  }
  t.diagnostic(`${hits} choques certos; olhando 50 ms depois, ${late} errariam`); assert.ok(hits > 12);
});
