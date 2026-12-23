import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { gripCenter, shooterRadius, StreetHand } from '../src/street/hand.ts';

const hand = new StreetHand(new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial(), .165), g = hand.skin.geometry, positions = g.getAttribute('position');

test('mão da rua: superfície fechada, apoiada no chão e com unhas', () => {
  const index = g.index!.array, edges = new Map<number, number>(), n = positions.count, roots = Int32Array.from({ length: n }, (_, i) => i);
  const root = (i: number) => { while (roots[i] !== i) { roots[i] = roots[roots[i]]; i = roots[i]; } return i; };
  for (let i = 0; i < index.length; i += 3) for (let j = 0; j < 3; j++) { const a = index[i + j], b = index[i + (j + 1) % 3], k = Math.min(a, b) * n + Math.max(a, b); edges.set(k, (edges.get(k) ?? 0) + 1); roots[root(a)] = root(b); }
  assert.equal([...edges.values()].filter(c => c % 2).length, 0, 'arestas abertas');
  assert.equal(new Set(Array.from({ length: n }, (_, i) => root(i))).size, 1, 'mais de um componente');
  for (const name of ['position', 'normal', 'skinAO', 'groove', 'tint', 'skinWeight']) assert.ok(Array.from(g.getAttribute(name).array).every(Number.isFinite), name);
  g.computeBoundingBox(); assert.ok(g.boundingBox!.min.y > -1.1 && g.boundingBox!.min.y < .2);
  assert.equal(hand.nails.length, 4); console.log({ vertices: n, triangulos: index.length / 3, chao: +g.boundingBox!.min.y.toFixed(2) });
});
test('a burquinha encosta em indicador e polegar; o polegar abre no teco', () => {
  const p = new THREE.Vector3();
  const near = (bone: number, charge: number, release: number) => {
    hand.pose(charge, release); hand.root.updateMatrixWorld(true); hand.skin.skeleton.update(); let d = Infinity; const w = g.getAttribute('skinWeight');
    for (let i = 0; i < positions.count; i++) if (w.getComponent(i, bone) > .5) { hand.skin.getVertexPosition(i, p); d = Math.min(d, p.distanceTo(gripCenter)); } return d - shooterRadius;
  };
  const rest = { polegar: near(1, 0, 0), indicador: near(2, 0, 0) }; console.log(rest);
  for (const gap of Object.values(rest)) assert.ok(Math.abs(gap) < .22, `folga ${gap}`);
  const front = (charge: number, release: number) => { hand.pose(charge, release); hand.root.updateMatrixWorld(true); hand.skin.skeleton.update(); let z = Infinity; const w = g.getAttribute('skinWeight'); for (let i = 0; i < positions.count; i++) if (w.getComponent(i, 1) > .95) z = Math.min(z, hand.skin.getVertexPosition(i, p).z); return z; };
  const idle = front(0, 0), charged = front(1, 0), flicked = front(0, 1); console.log({ recuo: +(charged - idle).toFixed(2), avanco: +(idle - flicked).toFixed(2) });
  assert.ok(charged > idle + .15, 'carregar recua o polegar'); assert.ok(flicked < idle - .8, 'o teco leva o polegar para a frente');
});
