import { test } from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import { RING as ring } from '../src/street/field.ts';
import { AID, Match } from '../src/street/match.ts';
import { dice, SHOOTER_RADIUS } from '../src/street/round.ts';

await RAPIER.init();
const DEG = Math.PI / 180, always = { ...AID, on: true, chance: 1 }, off = { ...AID, on: false };
type Inside = { behind: number; late: boolean; haul: Set<number>[] };
const inner = (m: Match) => m as unknown as Inside, end = (m: Match) => { while (m.round!.running) m.round!.step(); return m.settle(); };
const facing = (m: Match, t: { x: number; z: number }) => { const s = m.spot(); return Math.atan2(t.x - s.x, s.z - t.z); };
/** Fim de partida montado: ganhas de cada um, três no círculo perto da borda (ou o que restar), vez do jogador 0, que estava atrás. */
function staged(won: [number, number], help = always, seed = 3) {
  const m = new Match(seed, 3, ring, 2, help); m.phase = 'play'; let n = 0;
  for (const b of m.marbles.filter(b => b.place === 'ring').slice(0, won[0] + won[1])) { b.place = 'bag'; b.holder = n++ < won[0] ? 0 : 1; b.won = true; }
  m.inRing.forEach((b, i) => Object.assign(b, { x: ring.x - 14 + 14 * i, z: ring.z + 24, radius: SHOOTER_RADIUS })); m.rest[0] = { x: ring.x, z: ring.z + 90 }; inner(m).late = true; inner(m).behind = 0; return m;
}
const MISSES = [-2.6, -2, -1.5, 1.5, 2, 2.6], tries = (m: Match) => MISSES.map(e => m.aid(facing(m, m.inRing[0]) + e * DEG, .55) / DEG);

test('chance a mais: só no fim, só para quem estava atrás e enquanto estiver atrás', () => {
  const helped = tries(staged([1, 2])); console.log({ desvios: helped.map(v => +v.toFixed(2)) }); assert.ok(helped.some(v => v)); // 1 a 2, restam 3: ainda dá para virar
  for (const m of [staged([2, 1]), staged([1, 1]), staged([1, 2], off)]) assert.ok(tries(m).every(v => !v)); // na frente, empatado, desligada
  const other = staged([1, 2]); inner(other).behind = 1; assert.ok(tries(other).every(v => !v)); // o fim começou com o outro atrás
  const early = new Match(3, 3, ring, 2, always); early.phase = 'play'; early.fire(1.2, .5); end(early); assert.deepEqual([inner(early).late, inner(early).behind], [false, -1]);
});
test('chance a mais: desvio pequeno, que muda erro em acerto; errou feio continua errando', () => {
  const m = staged([1, 2]); let turned = 0;
  for (const e of MISSES) {
    const angle = facing(m, m.inRing[0]) + e * DEG, a = m.aid(angle, .55); assert.ok(Math.abs(a) <= AID.cap * DEG + 1e-4); if (!a) continue;
    const kind = (aid: number) => { const t = staged([1, 2]); t.fire(angle, .55, false, false, 'reto', aid); return end(t).kind; }; assert.notEqual(kind(0), 'again'); if (kind(a) === 'again') turned++;
  }
  assert.ok(turned >= 1); const first = facing(m, m.inRing[0]), last = facing(m, m.inRing.at(-1)!); // para fora das pontas não há outro alvo perto
  for (const e of [AID.near + .5, 8, 20]) { assert.equal(m.aid(first - e * DEG, .55), 0); assert.equal(m.aid(last + e * DEG, .55), 0); }
});
test('chance a mais: não ajuda a tirar a última de quem perderia com isso; contra a jogadeira do rival, ajuda', () => {
  const m = staged([0, 5]); assert.equal(m.inRing.length, 1); assert.ok(tries(m).every(v => !v));
  m.rest[1] = { x: ring.x + 50, z: ring.z + 60 }; inner(m).haul[1] = new Set([m.marbles.find(b => b.holder === 1 && b.won)!.id]);
  const rival = facing(m, m.rest[1]!), at = (e: number) => m.aid(rival + e * DEG, .4); assert.ok([-3, -2.7, -2.4, 2.4, 2.7, 3].some(e => at(e))); assert.ok([-6, -4, 4, 6].every(e => !at(e)));
});
test('chance a mais: nem sempre, e o sorteio depende só da semente e do número do teco', () => {
  const m = staged([1, 2], AID), e = MISSES.find((_, i) => tries(staged([1, 2]))[i])!, angle = facing(m, m.inRing[0]) + e * DEG; let helped = 0; const N = 300;
  for (let i = 0; i < N; i++) { Object.assign(m, { seed: 17 + i * 31 }); if (m.aid(angle, .55)) helped++; } console.log({ ajudou: helped, de: N });
  assert.ok(AID.chance < 1 && Math.abs(helped / N - AID.chance) < .09); assert.equal(m.aid(angle, .55), m.aid(angle, .55));
});
test('chance a mais: o teco de quem está na frente é idêntico com ela ligada ou desligada', () => {
  const run = (help: typeof AID) => { const m = staged([2, 1], help); m.fire(facing(m, m.inRing[0]) + 1 * DEG, .6); end(m); return JSON.stringify([m.marbles, m.rest, m.log]); }; assert.equal(run(always), run(off));
});
test('chance a mais: partidas com ajuda se refazem de semente, aposta e log, mesmo que a constante mude', () => {
  let helped = 0, games = 0;
  for (const seed of [109, 110, 96, 113, 150, 214, 229, 405]) { // sementes em que este robô recebe ajuda; se a física mudar, procure outras
    const m = new Match(seed, 3, ring, 2, always), random = dice(seed); let n = 0;
    while (m.phase !== 'end' && n++ < 80) {
      const who = m.who, near = m.inRing.map(t => ({ t, d: Math.hypot(t.x - m.spot().x, t.z - m.spot().z) })).sort((a, b) => a.d - b.d), { t, d } = near[Math.floor(random() * Math.min(3, near.length))], losing = m.total(who) < m.total(1 - who), { late, behind } = inner(m);
      m.fire(facing(m, t) + (random() + random() - 1) * 3.5 * DEG, Math.min(.75, .3 + d / 350 + .15 * random())); const s = m.log.at(-1)!; end(m);
      if (s.aid) { helped++; assert.ok(losing && late && behind === who); assert.ok(Math.abs(s.aid) <= AID.cap * DEG + 1e-4); }
    }
    games++; const log = JSON.parse(JSON.stringify(m.log)) as typeof m.log, whole = JSON.stringify([m.marbles, m.rest, m.log]);
    for (const help of games % 3 ? [off] : [AID, off, always]) { const again = new Match(m.seed, m.stake, ring, 2, help); for (const s of log) { again.replay(s); end(again); } assert.equal(JSON.stringify([again.marbles, again.rest, again.log]), whole); }
    if (games % 3 === 0) { const again = new Match(m.seed, m.stake, ring, 2, always); for (const s of log) { again.fire(s.angle, s.power, s.firm, s.up, s.grip); end(again); } assert.equal(JSON.stringify([again.marbles, again.rest, again.log]), whole); }
  }
  console.log({ partidas: games, tecosAjudados: helped }); assert.ok(helped > 2);
});
