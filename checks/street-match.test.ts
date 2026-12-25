import { test } from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import { ARENA, CURB, height, lift, LINE, RING as ring, room, solidStones } from '../src/street/field.ts';
import { Match, MOST, type Outcome } from '../src/street/match.ts';
import { calm, CALM, FULL, sway, SWAY } from '../src/street/nerve.ts';
import { dice, GRIP, Round, SHOOTER_RADIUS, STAND } from '../src/street/round.ts';

await RAPIER.init();
const shoot = (m: Match, angle: number, power: number, firm = false, up = false) => { const r = m.fire(angle, power, firm, up); while (r.running) r.step(); return m.settle(); };
const facing = (m: Match, t: { x: number; z: number }) => { const s = m.spot(); return Math.atan2(t.x - s.x, s.z - t.z); };
/** Mira uma das três mais próximas, com erro humano; às vezes de pé. */
function bot(m: Match, random: () => number) {
  const s = m.spot(), near = m.inRing.map(t => ({ t, d: Math.hypot(t.x - s.x, t.z - s.z) })).sort((a, b) => a.d - b.d), { t } = near[Math.floor(random() * Math.min(3, near.length))];
  const d = Math.hypot(t.x - s.x, t.z - s.z), up = random() < .25, error = (random() + random() + random() - 1.5) * .05;
  return shoot(m, facing(m, t) + error, up ? (d - 3 - STAND.near) / (STAND.far - STAND.near) : m.canFirm ? 1 : Math.min(.8, .3 + d / 350 + .25 * random()), m.canFirm, up);
}
/** Prepara a vez do jogador 0 sem tira-início, com burquinhas onde o teste quiser. */
function staged(place: { x: number; z: number }[], own = 0) {
  const m = new Match(3, MOST, ring); m.phase = 'play'; m.inRing.forEach((b, i) => { b.radius = SHOOTER_RADIUS; if (place[i]) Object.assign(b, place[i]); else { b.place = 'bag'; b.holder = i % 2; } });
  for (const b of m.marbles.filter(b => b.place === 'bag').slice(0, own)) { b.holder = 0; b.won = true; } return m;
}

test('começo: só a aposta está em jogo, com os mesmos tamanhos para todos, e o placar é zero', () => {
  for (const stake of [1, 3, 4, 7]) { const m = new Match(9, stake, ring); assert.equal(m.inRing.length, stake * 2); assert.deepEqual([m.total(0), m.total(1)], [0, 0]); assert.deepEqual([m.gain(0), m.gain(1)], [0, 0]); assert.deepEqual(m.marbles.slice(0, stake).map(b => b.radius), m.marbles.slice(stake).map(b => b.radius)); }
});
test('tira-início com cinco: mais perto do círculo começa, cada um fica onde parou; quem parou dentro vai para a linha e joga por último', () => {
  const m = new Match(5, 3, ring, 5), before = JSON.stringify(m.inRing), aim = facing(m, ring), gaps: number[] = []; let inside = -1;
  for (const [p, [off, power]] of [[.35, .3], [0, .3], [-.3, .3], [0, .1], [.2, .36]].entries()) {
    let o = undefined as Outcome | undefined; if (p === 1) { const r = m.fire(aim, power); r.bodies[0].setTranslation({ x: ring.x / 10, y: .4, z: (ring.z + 5) / 10 }, true); r.bodies[0].setLinvel({ x: 0, y: 0, z: 0 }, true); r.bodies[0].setAngvel({ x: 0, y: 0, z: 0 }, true); while (r.running) r.step(); o = m.settle(); } else o = shoot(m, aim + off, power);
    assert.equal(o.kind, 'order'); assert.equal(o.who, p); assert.deepEqual([o.taken, o.stolen], [0, 0]); if (o.gap! <= 0) { inside = p; gaps.push(Infinity); assert.equal(m.rest[p], null); } else { gaps.push(o.gap!); const r = m.rest[p]!; assert.ok(Math.abs(Math.hypot(r.x - ring.x, r.z - ring.z) - ring.radius - o.gap!) < .01); } assert.equal(o.first === undefined, p < 4);
  }
  assert.equal(inside, 1); assert.equal(JSON.stringify(m.inRing), before); assert.equal(m.phase, 'play'); assert.deepEqual(m.turns, [0, 1, 2, 3, 4].sort((a, b) => gaps[a] === gaps[b] ? 0 : gaps[a] - gaps[b])); assert.equal(m.turns.at(-1), 1); assert.equal(m.who, m.turns[0]);
  // A vez segue essa ordem, e não a de quem sentou primeiro
  for (let i = 1; i <= 5; i++) { const o = shoot(m, m.who === 1 ? 1.5 : facing(m, ring) + Math.PI, .1); if (o.kind === 'pass') assert.equal(m.who, m.turns[i % 5]); }
});
test('tira-início: bater no outro não vale: ele volta ao lugar, e ninguém fica em cima de ninguém', () => {
  const m = new Match(5, 3, ring), aim = facing(m, ring); shoot(m, aim, .15); const at = { ...m.rest[0]! }; const o = shoot(m, aim, .15); assert.equal(o.stolen, 0); assert.deepEqual(m.rest[0], at);
  const [a, b] = m.rest; assert.ok(a && b && Math.hypot(a.x - b.x, a.z - b.z) > SHOOTER_RADIUS * 2);
});
test('força cansa a mão: ela perde alcance, não basta fugir do máximo, e teco fraco descansa; a Mão Firme não sente', () => {
  const m = staged([{ x: ring.x + 14, z: ring.z - 8 }]), again = (power: number, times: number, firm = false) => { for (let i = 0; i < times; i++) { m.who = 0; m.rest[0] = { x: 90, z: 0 }; shoot(m, 1.2, power, firm); } m.who = 0; return m.limit(); };
  assert.equal(m.limit(), 1); const once = again(1, 1); assert.ok(once < .6, String(once)); const p = m.log.at(-1)!.power; again(1, 1); assert.equal(p, 1); assert.ok(m.log.at(-1)!.power <= once + .001, 'pedir tudo não passa do que a mão alcança');
  assert.equal(again(.3, 6), 1); assert.ok(again(.75, 4) < .75, 'sempre forte também cansa'); assert.equal(again(.3, 6), 1); assert.ok(again(.5, 6) === 1, 'força média não cansa');
  again(1, 1); m.focus[0] = FULL; const before = m.tired[0]; assert.equal(m.limit(true), 1); m.rest[0] = { x: 90, z: 0 }; shoot(m, 1.2, 1, true); assert.equal(m.log.at(-1)!.power, 1); assert.equal(m.tired[0], before);
});
test('tirou e saiu: continua de onde parou; errou: passa a vez', () => {
  const m = staged([{ x: ring.x, z: ring.z }, { x: ring.x + 12, z: ring.z }]); let found: Outcome | undefined;
  for (let p = .5; p < 1 && !found; p += .05) { const t = staged([{ x: ring.x, z: ring.z + 22 }, { x: ring.x + 14, z: ring.z - 14 }]); const o = shoot(t, facing(t, t.inRing[0]), p); if (o.taken && o.kind !== 'inside') { found = o; assert.equal(o.kind, 'again'); assert.equal(t.who, 0); assert.ok(t.rest[0]); assert.ok(Math.hypot(t.spot().x - ring.x, t.spot().z - ring.z) > ring.radius); } }
  assert.ok(found, 'nenhuma força tirou e saiu'); const miss = shoot(m, 1.2, .5); assert.equal(miss.kind, 'pass'); assert.equal(m.who, 1); assert.ok(m.rest[0]);
});
test('parou dentro: devolve tudo da partida e volta para a linha', () => {
  const m = staged([{ x: ring.x + 14, z: ring.z - 8 }], 4), had = m.total(0); m.rest[0] = { x: ring.x - 6, z: ring.z + 40 }; const o = shoot(m, 0, .08);
  assert.equal(o.kind, 'inside'); assert.equal(o.returned, 4); assert.equal(m.total(0), had - 4); assert.equal(m.rest[0], null); assert.equal(m.who, 1); assert.equal(m.inRing.length, 5);
});
/** Dá ao jogador 1 burquinhas ganhas nesta partida. */
const gains = (m: Match, n: number) => { const own = m.marbles.filter(b => b.place === 'bag').slice(0, n); own.forEach(b => { b.holder = 1; b.won = true; }); return own; };
test('acertou a jogadeira do outro: leva tudo o que ele ganhou na partida, de qualquer rodada, e joga de novo', () => {
  const m = staged([{ x: ring.x, z: ring.z - 20 }]); gains(m, 2); m.rest[0] = { x: 70, z: -60 }; m.rest[1] = { x: 70, z: -85 };
  const before = m.total(0), his = m.total(1), o = shoot(m, 0, .3); assert.deepEqual([o.stolen, o.bare, o.kind, m.who], [2, false, 'again', 0]); assert.deepEqual([m.total(0), m.total(1)], [before + 2, his - 2]); // o que ele guardou no saquinho sem apostar fica com ele
});
test('acertou a jogadeira de quem não ganhou nada: não vale, passa a vez', () => {
  const m = staged([{ x: ring.x, z: ring.z - 20 }]); m.rest[0] = { x: 70, z: -60 }; m.rest[1] = { x: 70, z: -85 }; const before = m.total(0), o = shoot(m, 0, .3);
  assert.deepEqual([o.stolen, o.bare, o.kind, m.total(0), m.who], [0, true, 'pass', before, 1]);
});
test('roubo vai e volta a qualquer momento, mesmo depois de quem levou jogar de novo sem tirar nada', () => {
  // tecos de verdade, num corredor longe do círculo; os dois jogam sempre um contra o outro ou para o lado vazio
  const m = staged([{ x: ring.x, z: ring.z - 20 }]), [own] = gains(m, 1); m.rest[0] = { x: 70, z: -60 }; m.rest[1] = { x: 70, z: -85 };
  const hit = () => { const o = shoot(m, facing(m, m.rest[1 - m.who]!), .282); return [o.who, o.kind, o.stolen, o.bare, own.holder]; }, miss = () => { const o = shoot(m, facing(m, m.rest[1 - m.who]!) + Math.PI / 2, .03); assert.deepEqual([o.kind, o.stolen, o.bare], ['pass', 0, false]); };
  for (const who of [0, 1, 0, 1]) { assert.deepEqual(hit(), [who, 'again', 1, false, who]); miss(); } // um leva e erra, o outro bate e leva de volta
  miss(); assert.equal(m.who, 1); miss(); // o jogador 1, dono dela agora, jogou de novo sem tirar nada: continua podendo perder
  assert.deepEqual(hit(), [0, 'again', 1, false, 0]); assert.equal(m.who, 0); assert.deepEqual(hit(), [0, 'pass', 0, true, 0]); // segunda batida na mesma vez: já não há nada a levar
});
test('bateu no rival e o empurrou para dentro: leva as ganhas dele, e ele volta para a linha', () => {
  let seen = 0;
  for (let power = .1; power < .5; power += .02) {
    const m = staged([{ x: ring.x + 20, z: ring.z - 16 }]); gains(m, 3); m.rest[1] = { x: ring.x, z: ring.z + ring.radius + 4 }; m.rest[0] = { x: ring.x, z: ring.z + ring.radius + 24 };
    const mine = m.total(0), his = m.total(1), o = shoot(m, 0, power); if (!o.sunk || o.kind === 'inside' || o.taken) continue; seen++;
    assert.deepEqual([o.stolen, o.sent, o.returned, o.kind], [3, 0, 0, 'again']); assert.deepEqual([m.total(0), m.total(1), m.inRing.length], [mine + 3, his - 3, 1]); assert.equal(m.rest[1], null); assert.ok(m.rest[0]);
  }
  assert.ok(seen, 'nenhuma força empurrou para dentro');
});
test('acabou o tempo: a partida fecha como está, e as do círculo não contam para ninguém', () => {
  const m = staged([{ x: ring.x, z: ring.z - 20 }, { x: ring.x + 9, z: ring.z }]); const totals = [m.total(0), m.total(1)]; gains(m, 0); m.close();
  assert.equal(m.phase, 'end'); assert.equal(m.inRing.length, 2); assert.deepEqual([m.total(0), m.total(1)], totals); assert.equal(totals[0] + totals[1], 2 * MOST - 2); assert.equal(m.gain(0) + m.gain(1), 0); assert.equal(m.gain(0), totals[0] + 2 - MOST); assert.equal(m.gain(1), totals[1] - MOST); // o que sobrou volta para quem pôs assert.equal(m.winner, totals[0] === totals[1] ? -1 : totals[0] > totals[1] ? 0 : 1);
});
test('mão encostada no meio-fio sobe, e o teco elevado cai à mesma distância', () => {
  const wall = ARENA.z - ARENA.halfZ + 1.6, out = Math.PI; // de costas para o meio-fio do fundo, jogando para +z
  assert.ok(Math.abs(lift(0, wall, out) - CURB.height) < .01); assert.ok(lift(0, wall, 0) < 1); assert.equal(lift(LINE.x, LINE.z, 0), 0);
  const land = (x: number, z: number, angle: number, up: number) => { const from = { x, y: GRIP + height(x, z) + up, z }, r = new Round(from, SHOOTER_RADIUS, [{ x: 130, z: 10, radius: 1.5 }], ring); r.fire(from, angle, .5); while (r.running && r.position(0).y - height(r.position(0).x, r.position(0).z) > SHOOTER_RADIUS + .15) r.step(); const p = r.position(0); r.free(); return Math.hypot(p.x - x, p.z - z); };
  const low = land(0, wall, out, 0), high = land(0, wall, out, CURB.height); console.log({ rasteiro: +low.toFixed(1), elevado: +high.toFixed(1) }); assert.ok(Math.abs(low - high) < 9);
});
test('Mão Firme do meio-fio não quica por cima das bolinhas', () => {
  const clear = [-40, -30, -20, -10, 0, 10, 20, 30, 40].filter(x => solidStones.every(s => Math.abs(s.x - x) > s.size + 5 || s.z > ring.z)); assert.ok(clear.length >= 2);
  for (const x of clear.slice(0, 3)) for (const power of [.7, 1]) {
    const peak = (firm: boolean) => { const m = staged([{ x: ring.x, z: ring.z }]); m.rest[0] = { x, z: ARENA.z - ARENA.halfZ + 2 }; m.focus[0] = 3; const r = m.fire(Math.PI, power, firm); let top = 0, landed = false; while (r.running) { r.step(); const p = r.position(0), above = p.y - height(p.x, p.z) - SHOOTER_RADIUS; if (above < .1) landed = true; if (landed && p.z < ring.z) top = Math.max(top, above); } assert.ok(landed); return top; };
    const firm = peak(true), plain = peak(false); assert.ok(firm < plain + 1, `x ${x} força ${power}: quicou ${firm.toFixed(1)} cm, comum ${plain.toFixed(1)}`);
  }
});
test('Mão Firme de qualquer lado do meio-fio cruza o círculo na altura das bolinhas', () => {
  // todas as saídas sem pedra no caminho, e não só as primeiras: que parte do trajeto dentro do círculo fica baixa o bastante para acertar
  const near = 2.6, back = ARENA.z - ARENA.halfZ + near, front = ARENA.z + ARENA.halfZ - near, left = ARENA.x - ARENA.halfX + near, right = ARENA.x + ARENA.halfX - near;
  const starts = [...Array.from({ length: 13 }, (_, i) => [[i * 10 - 60, back], [i * 10 - 60, front]]).flat(), ...Array.from({ length: 9 }, (_, i) => [[left, ring.z - 60 + i * 15], [right, ring.z - 60 + i * 15]]).flat()];
  const free = starts.filter(([x, z]) => { const dx = ring.x - x, dz = ring.z - z, l = Math.hypot(dx, dz); return !solidStones.some(s => { const t = ((s.x - x) * dx + (s.z - z) * dz) / l ** 2; return t > 0 && t < 1 && Math.abs((s.x - x) * dz - (s.z - z) * dx) / l < s.size + 2.5; }); }); assert.ok(free.length >= 30, `${free.length} livres`);
  const share = (x: number, z: number, firm: boolean) => {
    const m = staged([Math.abs(z - ring.z) < 20 ? { x: ring.x, z: ring.z + 28 } : { x: ring.x + 28, z: ring.z }]); m.rest[0] = { x, z }; m.focus[0] = 3; const r = m.fire(Math.atan2(ring.x - x, z - ring.z), 1, firm); let low = 0, all = 0;
    while (r.running) { r.step(); const p = r.position(0); if (Math.hypot(p.x - ring.x, p.z - ring.z) < ring.radius) { all++; low += +(p.y - height(p.x, p.z) - SHOOTER_RADIUS < 2.2); } else if (all) break; } return all ? low / all : 0;
  };
  const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length, firm = free.map(([x, z]) => share(x, z, true)), plain = free.map(([x, z]) => share(x, z, false)); console.log({ livres: free.length, firme: +mean(firm).toFixed(2), comum: +mean(plain).toFixed(2), pior: +Math.min(...firm).toFixed(2) });
  assert.ok(mean(firm) > .88); assert.ok(mean(firm) > mean(plain) + .15); assert.ok(Math.min(...firm) > .3);
});
test('com força total, nem um ressalto alto faz a jogadeira pular o meio-fio e sumir', () => {
  // tecos que escapavam da rua com o muro invisível de 95 cm; se o relevo ou as pedras mudarem, procure outros
  let top = 0;
  for (const i of [274, 1234, 1382, 1522, 1844, 2214, 2682, 2660, 3056, 3430, 3718, 3736, 4088, 4094, 4262, 5592, 5736, 6164, 6260, 6022, 6452, 7112, 7218, 7120]) {
    const m = staged([{ x: ring.x, z: ring.z }]); m.rest[0] = { x: ARENA.x + ARENA.halfX * .7 * Math.sin(i * 2.4), z: ARENA.z + ARENA.halfZ * .7 * Math.cos(i * 1.7) }; const r = m.fire(i * .61, 1);
    while (r.running) { r.step(); top = Math.max(top, r.position(0).y); } const p = r.position(0); assert.ok(room(p.x, p.z) > -.5 && p.y > height(p.x, p.z) - 1, `teco ${i}: parou em ${p.x.toFixed(0)}, ${p.y.toFixed(0)}, ${p.z.toFixed(0)}`);
  } console.log({ maisAlto: +top.toFixed(0) }); assert.ok(top > 100); // senão estes tecos já não provam nada
});
test('de pé: a força decide onde cai, e a partida guarda a postura', () => {
  let before = 0;
  for (const power of [.1, .4, .7, 1]) {
    const m = staged([{ x: ring.x + 20, z: ring.z - 20 }]); m.rest[0] = { x: 90, z: 0 }; const r = m.fire(0, power, false, true); assert.equal(m.log.at(-1)!.up, true);
    while (r.running && r.position(0).y - height(r.position(0).x, r.position(0).z) > SHOOTER_RADIUS + .2) r.step(); const p = r.position(0), d = Math.hypot(p.x - 90, p.z), want = STAND.near + (STAND.far - STAND.near) * power;
    assert.ok(Math.abs(d - want) < 6, `força ${power}: caiu a ${d.toFixed(0)} cm, esperado ${want.toFixed(0)}`); assert.ok(d > before); before = d;
  }
});
test('tremor: nenhum até 40%, cresce com a força, limitado e repetível; de pé treme menos', () => {
  const peak = (p: number) => Math.max(...Array.from({ length: 400 }, (_, i) => Math.abs(sway(p, i / 100))));
  assert.equal(peak(CALM), 0); assert.ok(calm(true) > CALM && Math.abs(sway(1, .2, 1, true)) < Math.abs(sway(1, .2))); assert.ok(peak(.55) > 0 && peak(.55) < peak(.75) / 2 && peak(.75) < peak(1) * .65); assert.ok(peak(1) <= SWAY); assert.equal(sway(.9, 1.23), sway(.9, 1.23));
  assert.ok(Array.from({ length: 200 }, (_, i) => sway(1, i / 100)).filter((v, i, a) => i && Math.sign(v) !== Math.sign(a[i - 1])).length >= 4, 'precisa passar pelo centro várias vezes para dar chance de acertar o momento');
});
test('Mão Firme: enche com acertos, só vale cheia, gasta ao usar; errar e parar dentro cobram', () => {
  const m = staged([{ x: ring.x, z: ring.z - 14 }, { x: ring.x + 14, z: ring.z }]);
  m.focus[0] = 2; assert.equal(m.canFirm, false); m.fire(1.2, .5, true); assert.equal(m.log.at(-1)!.firm, undefined); while (m.round!.running) m.round!.step();
  assert.equal(m.settle().kind, 'pass'); assert.equal(m.focus[0], 1);
  const n = staged([{ x: ring.x + 14, z: ring.z - 8 }]); n.focus[0] = 3; n.rest[0] = { x: ring.x - 6, z: ring.z + 40 }; assert.ok(n.canFirm); assert.equal(shoot(n, 0, .08).kind, 'inside'); assert.equal(n.focus[0], 0);
  const f = staged([{ x: ring.x + 14, z: ring.z - 8 }]); f.focus[0] = 3; shoot(f, 1.2, 1, true); assert.equal(f.focus[0], 0); assert.equal(f.log[0].firm, true);
});
test('partidas inteiras: terminam, conservam as burquinhas e podem ser refeitas só com semente e tecos', () => {
  let used = 0; const shots: number[] = []; let raised = 0, charged = 0;
  for (let g = 0; g < 16; g++) {
    const m = new Match(100 + g, g % 2 ? 4 : 3, ring), random = dice(g + 1); let n = 0;
    while (m.phase !== 'end' && n++ < 300) {
      const o = bot(m, random); if (o.ready) charged++; for (const f of m.focus) assert.ok(f >= 0 && f <= FULL); assert.equal(m.marbles.length, m.stake * 2); assert.equal(m.inRing.length + m.total(0) + m.total(1), m.stake * 2); assert.equal(m.gain(0) + m.gain(1), 0);
      for (const b of m.inRing) assert.ok(Math.hypot(b.x - ring.x, b.z - ring.z) <= ring.radius + b.radius + .01); m.rest.forEach(r => { if (r) { assert.ok(room(r.x, r.z) > .8); if (lift(r.x, r.z, Math.atan2(ring.x - r.x, r.z - ring.z)) > 1) raised++; } }); if (o.kind === 'inside') assert.equal(m.rest[o.who], null);
    }
    used += m.log.filter(s => s.firm).length; assert.equal(m.phase, 'end', `partida ${g} não terminou`); shots.push(n);
    if (g < 4) { const again = new Match(m.seed, m.stake, ring); m.log.forEach(s => shoot(again, s.angle, s.power, s.firm, s.up)); assert.equal(JSON.stringify(again.marbles), JSON.stringify(m.marbles)); }
  }
  shots.sort((a, b) => a - b); console.log({ tecos: `${shots[0]}–${shots.at(-1)}`, mediana: shots[8], elevados: raised, barrasCheias: charged, especiaisUsados: used });
});
