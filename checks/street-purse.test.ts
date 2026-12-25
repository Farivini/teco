import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { change, FIRST, FULL_BAG, purseOf, purses } from '../src/street/purse.ts';

const box = new Map<string, string>(), put = (v: unknown) => Object.defineProperty(globalThis, 'localStorage', { value: v, configurable: true, writable: true });
const store = { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v) };
beforeEach(() => { box.clear(); put(store); });

test('saquinho: nick novo tem 5, acumula de uma partida para a outra e não muda sozinho de um dia para o outro', () => {
  assert.equal(purseOf('Vini', '2026-12-25').marbles, FIRST); change('Vini', 3, 1, '2026-12-25'); change('vini', 2, 1, '2026-12-25');
  assert.deepEqual(purseOf('VINI', '2026-12-25'), { name: 'Vini', marbles: 10, wins: 2 }); assert.equal(purseOf('Vini', '2027-02-01').marbles, 10); assert.equal(purses().length, 1);
  change('Duda', -2, 0, '2026-12-25'); assert.equal(purseOf('Duda', '2026-12-26').marbles, 3); // tem alguma: fica com o que tem
});
test('saquinho: zerou, só no dia seguinte volta com 5, e as vitórias continuam', () => {
  change('Duda', 0, 4, '2026-12-25'); change('Duda', -5, 0, '2026-12-25'); assert.equal(purseOf('Duda', '2026-12-25').marbles, 0); change('Duda', 0, 0, '2026-12-25'); assert.equal(purseOf('Duda', '2026-12-25').marbles, 0);
  assert.deepEqual(purseOf('Duda', '2026-12-26'), { name: 'Duda', marbles: FIRST, wins: 4 }); change('Duda', -1, 0, '2026-12-26'); assert.equal(purseOf('Duda', '2026-12-28').marbles, 4);
});
test('saquinho: o dono pode pôr mais, inclusive para quem zerou hoje; nunca fica negativo nem passa do limite', () => {
  change('Bia', -9, 0, '2026-12-25'); assert.equal(purseOf('Bia', '2026-12-25').marbles, 0); assert.equal(change('Bia', 5, 0, '2026-12-25').marbles, 5); assert.equal(change('Bia', 5000).marbles, FULL_BAG);
});
test('saquinho: lixo guardado, nick esquisito e falta de armazenamento não quebram', () => {
  for (const bad of ['{', 'null', '{}', '[null,3,{"name":5}]']) { box.set('teco.saquinhos', bad); assert.deepEqual(purses(), []); assert.equal(purseOf('Vini').marbles, FIRST); }
  box.set('teco.saquinhos', '[{"name":"A","marbles":"muitas","wins":-3},{"name":"B","marbles":1e9,"wins":2.7}]'); assert.equal(purseOf('A').marbles, 0); assert.equal(purseOf('A').wins, 0); assert.deepEqual(purseOf('B'), { name: 'B', marbles: FULL_BAG, wins: 2 });
  change('__proto__', 2); assert.equal(purseOf('__proto__').marbles, 7); put({ getItem() { throw new Error('bloqueado'); }, setItem() { throw new Error('bloqueado'); } }); assert.equal(purseOf('Vini').marbles, FIRST); assert.equal(change('Vini', 1).marbles, 6);
});
