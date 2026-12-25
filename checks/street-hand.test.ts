import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loads, pack, unpack } from '../src/street/packed.ts';
import { carving, gripCenter, parcel, shooterRadius, StreetHand } from '../src/street/hand.ts';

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
for (const grip of ['volta', 'curva'] as const) test(`pegada ${grip}: montada aos poucos, troca só com a mão parada, fechada e com a burquinha no mesmo lugar`, () => {
  hand.pose(0, 0); const before = hand.grip; hand.hold(grip); hand.pose(0, 0); assert.equal(hand.grip, before, 'ainda não está pronta');
  let slices = 1; while (!hand.prepare(grip, 8)) slices++; assert.ok(slices > 10, `${slices} fatias`); hand.pose(.5, 0); assert.equal(hand.grip, before, 'não troca no meio da carga'); hand.pose(0, 0); assert.equal(hand.grip, grip);
  const g = hand.skin.geometry, pos = g.getAttribute('position'), index = g.index!.array, edges = new Map<number, number>(), p = new THREE.Vector3();
  for (let i = 0; i < index.length; i += 3) for (let j = 0; j < 3; j++) { const a = index[i + j], b = index[i + (j + 1) % 3], k = Math.min(a, b) * pos.count + Math.max(a, b); edges.set(k, (edges.get(k) ?? 0) + 1); }
  assert.equal([...edges.values()].filter(c => c % 2).length, 0, 'arestas abertas');
  for (const [charge, release] of [[0, 0], [1, 0], [0, 1]]) {
    hand.pose(charge, release); hand.root.updateMatrixWorld(true); hand.skin.skeleton.update(); let gap = Infinity, low = Infinity;
    for (let i = 0; i < pos.count; i++) { hand.skin.getVertexPosition(i, p); assert.ok(Number.isFinite(p.x + p.y + p.z)); gap = Math.min(gap, p.distanceTo(gripCenter)); low = Math.min(low, p.y); }
    if (!charge && !release) assert.ok(Math.abs(gap - shooterRadius) < .22, `folga ${gap - shooterRadius}`); assert.ok(low > -1.2, `chão ${low}`);
  }
  hand.pose(0, 0); hand.hold('reto'); hand.pose(0, 0); assert.equal(hand.grip, 'reto');
});
test('mão esculpida fora da linha principal: idêntica à montada aqui, mesmo depois da viagem', () => {
  const work = carving('reto', .165); let next = work.next(); while (!next.done) next = work.next(); const sent = parcel('reto', next.value);
  const far = new StreetHand(new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial(), .165, false); far.pose(.5, 0); far.adopt(structuredClone(sent, { transfer: loads(sent) })); far.pose(0, 0); assert.equal(far.grip, 'reto');
  const near = new StreetHand(new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial(), .165), [a, b] = [far, near].map(h => h.skin.geometry); assert.deepEqual(a.index!.array, b.index!.array);
  for (const name of Object.keys(b.attributes)) assert.deepEqual(a.getAttribute(name).array, b.getAttribute(name).array, name);
  for (const name of ['position', 'normal'] as const) b.morphAttributes[name]!.forEach((m, i) => assert.deepEqual(a.morphAttributes[name]![i].array, m.array, `alvo ${name}`));
});
test('mão pronta no arquivo do build: mesma malha, com menos de dois centésimos de milímetro de diferença; arquivo cortado é recusado', () => {
  const work = carving('volta', .18); let next = work.next(); while (!next.done) next = work.next(); const made = parcel('volta', next.value), bytes = pack(made), read = unpack(bytes); assert.equal(read.grip, 'volta'); assert.equal(read.parts.length, made.parts.length);
  const worst = (a: ArrayLike<number>, b: ArrayLike<number>) => { assert.equal(a.length, b.length); let most = 0; for (let i = 0; i < a.length; i++) most = Math.max(most, Math.abs(a[i] - b[i])); return most; };
  made.parts.forEach((p, i) => {
    const q = read.parts[i]; assert.deepEqual(q.index, p.index); assert.deepEqual(q.attributes.map(a => [a[0], a[2], a[1].constructor]), p.attributes.map(a => [a[0], a[2], a[1].constructor])); assert.deepEqual(q.morphs.map(m => [m[0], m[1].length]), p.morphs.map(m => [m[0], m[1].length]));
    p.attributes.forEach(([name, a], k) => assert.ok(worst(a, q.attributes[k][1]) <= (name === 'position' ? .002 : name === 'skinIndex' ? 0 : .003), name)); p.morphs.forEach(([name, all], k) => all.forEach((a, t) => assert.ok(worst(a, q.morphs[k][1][t]) < .003, `alvo ${name}`)));
    const w = q.attributes.find(a => a[0] === 'skinWeight')![1]; for (let v = 0; v < w.length; v += 4) assert.ok(Math.abs(w[v] + w[v + 1] + w[v + 2] + w[v + 3] - 1) < 1e-6);
  });
  assert.throws(() => unpack(bytes.subarray(0, bytes.length - 100)));
});
