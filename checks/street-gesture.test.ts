import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Pull } from '../src/street/gesture.ts';

const REACH = 150, X = 200, Y = 650;
/** Percorre pontos [ms, recuo, lado] na taxa da tela, com tremor de ±0,7 px. `quiet`: sem tremor, e parado não gera eventos, como no navegador. Devolve o que aconteceu. */
function trace(points: [number, number, number?][], hz = 60, lift = true, quiet = false) {
  const p = new Pull(X, Y, 0, REACH), end = points.at(-1)!; let fired = -1, i = 0, n = 0, was = '';
  const at = (t: number) => { while (i < points.length - 2 && t > points[i + 1][0]) i++; const [a, b] = [points[i], points[i + 1]], k = Math.min(1, (t - a[0]) / (b[0] - a[0])); return [X + (a[2] ?? 0) + ((b[2] ?? 0) - (a[2] ?? 0)) * k, Y + a[1] + (b[1] - a[1]) * k]; };
  for (let t = 1000 / hz; t < end[0]; t += 1000 / hz) { const [x, y] = at(t), e = quiet ? 0 : Math.sin(n++ * 2.4) * .7; if (quiet && was === `${x} ${y}`) continue; was = `${x} ${y}`; if (p.move(x + e, y - e, t)) { fired = t; break; } }
  if (fired < 0 && lift) { const [x, y] = at(end[0]); if (p.up(x, y, end[0])) fired = end[0]; }
  return { fired: fired >= 0, at: fired, power: p.power, side: p.side, cock: p.cock, pushing: p.pushing };
}
const full = (back: number) => .1 + .9 * (back - 24) / (REACH - 24), near = (a: number, b: number, e = .04) => assert.ok(Math.abs(a - b) <= e, `${a.toFixed(3)} ≠ ${b.toFixed(3)}`);

for (const hz of [30, 60, 120]) {
  test(`${hz} Hz: tirar o dedo parado atira com a força do recuo`, () => { const r = trace([[0, 0], [400, 100], [700, 100]], hz); assert.ok(r.fired); near(r.power, full(100)); });
  test(`${hz} Hz: empurrar para a frente atira ao passar pela burquinha, com a força armada`, () => {
    for (const ms of [60, 100, 140]) { const r = trace([[0, 0], [400, 100], [650, 100], [650 + ms, -40]], hz); assert.ok(r.fired && r.at <= 650 + ms, `${ms} ms`); near(r.power, full(100)); }
  });
  test(`${hz} Hz: dedo imóvel, sem eventos, e depois empurrão: vale a força armada`, () => { for (const wait of [40, 300, 2000]) { const r = trace([[0, 0], [400, 100], [400 + wait, 100], [500 + wait, -40]], hz, true, true); assert.ok(r.fired); near(r.power, full(100), .06); } });
  test(`${hz} Hz: puxar e empurrar sem parar também vale`, () => { const r = trace([[0, 0], [300, 110], [400, -30]], hz); assert.ok(r.fired); near(r.power, full(110), .12); });
  test(`${hz} Hz: voltar em meio segundo, de qualquer recuo, desiste`, () => { for (const back of [50, 90, 150]) assert.ok(!trace([[0, 0], [300, back], [500, back], [1000, 0], [1200, 0]], hz).fired, `${back} px`); });
  test(`${hz} Hz: empurrão de recuo curto também atira`, () => { const r = trace([[0, 0], [300, 45], [500, 45], [600, -15]], hz); assert.ok(r.fired); near(r.power, full(45)); });
  test(`${hz} Hz: voltar devagar diminui, e até a origem desiste`, () => {
    const less = trace([[0, 0], [300, 130], [700, 70], [900, 70]], hz); assert.ok(less.fired); near(less.power, full(70)); assert.ok(!trace([[0, 0], [300, 130], [900, 2], [1100, 2]], hz).fired);
  });
  test(`${hz} Hz: diminuiu, parou e empurrou: vale a força reduzida`, () => { const r = trace([[0, 0], [300, 140], [650, 80], [900, 80], [990, -30]], hz); assert.ok(r.fired); near(r.power, full(80)); });
}
test('escorregão ao tirar o dedo não muda a força nem vira empurrão', () => { const r = trace([[0, 0], [400, 100], [700, 100], [716, 93]]); assert.ok(r.fired); near(r.power, full(100)); });
test('empurrão torto não muda a mira', () => { const r = trace([[0, 0], [400, 100, 50], [650, 100, 50], [740, -30, 120]]); assert.ok(r.fired); near(r.side, 20, 3); });
test('o arco natural do dedão não mexe na mira', () => { assert.equal(trace([[0, 0], [400, 110, 28], [700, 110, 28]]).side, 0); });
test('empurrão que freia no meio volta a ser ajuste', () => { const r = trace([[0, 0], [400, 130], [600, 130], [660, 80], [1000, 80]]); assert.ok(r.fired); near(r.power, full(80)); });
test('empurrão curto e rápido, com o dedo saindo no caminho, vale a força armada', () => { const r = trace([[0, 0], [400, 100], [650, 100], [700, 55]]); assert.ok(r.fired); near(r.power, full(100)); });
test('toque sem puxar, ou empurrar sem ter armado, não atira', () => { assert.ok(!trace([[0, 0], [200, 3]]).fired); assert.ok(!trace([[0, 0], [90, -80]]).fired); });
test('o dedão acompanha o dedo o tempo todo', () => { assert.ok(trace([[0, 0], [150, 15]], 60, false).cock > .05); near(trace([[0, 0], [300, 75], [500, 75]], 60, false).cock, .5, .02); });
test('voltou rápido e parou no meio: a força passa a ser a do lugar onde o dedo parou, mesmo sem eventos', () => {
  const p = new Pull(X, Y, 0, REACH); p.move(X, Y + 120, 300); assert.ok(!p.move(X, Y + 60, 380)); near(p.power, full(120)); assert.ok(!p.rest(400)); assert.ok(p.rest(500)); near(p.power, full(60)); assert.ok(!p.pushing);
  assert.ok(!p.rest(600)); assert.ok(p.up(X, Y + 60, 900)); near(p.power, full(60));
});
test('notar a parada não perde eventos que chegaram atrasados', () => {
  const p = new Pull(X, Y, 0, REACH); p.move(X, Y + 120, 300); p.move(X, Y + 60, 380); p.rest(520); assert.ok(p.move(X, Y - 5, 410)); near(p.power, full(120));
});
