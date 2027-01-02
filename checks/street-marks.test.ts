import test from 'node:test';
import assert from 'node:assert/strict';
import { height } from '../src/street/field.ts';
import { Breath, Marks, Motes } from '../src/street/marks.ts';

const roll = (m: Marks, id: number, x: number, from: number, to: number, step: number, lift = 0) => { for (let z = from; z >= to; z -= step) m.watch(id, { x, y: height(x, z) + 1.5 + lift, z }, 1.5); };
test('marca: rolar risca a terra, colada no relevo, igual em celular rápido ou lento', () => {
  const counts = [.7, 5, 21].map(step => { const m = new Marks(); m.ground(1); roll(m, 0, 4, -20, -146, step); const p = m.mesh.geometry.getAttribute('position'); for (let i = 0; i < m.count * 4; i++) assert.ok(Math.abs(p.getY(i) - height(p.getX(i), p.getZ(i)) - .04) < .01); return m.count; });
  assert.ok(Math.min(...counts) > 80 && Math.max(...counts) - Math.min(...counts) <= 2, String(counts));
});
test('marca: no ar não risca, ao cair faz covinha, e um teco não se liga ao outro', () => {
  const m = new Marks(); m.ground(1); roll(m, 0, 0, -20, -60, 2, 9); assert.equal(m.count, 0); m.watch(0, { x: 0, y: height(0, -62) + 1.5, z: -62 }, 1.5); assert.equal(m.count, 1);
  m.lift(); m.watch(0, { x: 0, y: height(0, -10) + 1.5, z: -10 }, 1.5); assert.equal(m.count, 1);
});
test('marca: dá a volta sem crescer e some na partida nova, não na mesma recarregada', () => {
  const m = new Marks(); m.ground(5); for (let k = 0; k < 12; k++) { m.lift(); roll(m, 0, k * 2 - 12, -10, -240, 3); } assert.ok(m.count > Marks.MAX); assert.equal(m.mesh.geometry.drawRange.count, Marks.MAX * 6);
  const count = m.count; m.ground(5); assert.equal(m.count, count); m.ground(6); assert.equal(m.count, 0); assert.equal(m.mesh.visible, false);
});
test('poeira: fica no ar e só pede desenho por pouco tempo, e nunca em celular que não dá conta', () => {
  const p = new Motes().mesh.geometry.getAttribute('position'); assert.ok([...p.array].every(Number.isFinite)); for (let i = 0; i < p.count; i++) assert.ok(p.getY(i) > 3);
  const run = (each: number) => { const b = new Breath(); b.touch(0); let n = 0, own = false; for (let now = 0; now < 60_000; now += own ? each : 16) { own = b.due(now, own ? each / 1000 : .016); if (own) { n++; b.did(now, true); } } return n; };
  const fast = run(16), slow = run(90); assert.ok(fast > 250 && fast < 420, String(fast)); assert.ok(slow <= 4, String(slow));
});
