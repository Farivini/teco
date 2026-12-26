import { asin, atan2, cos, hypot, sin } from './exact.ts';
import { height, lift, LINE, room, solidStones } from './field.ts';
import { dice, drawSize, EFFECT, GRIP, Round, scatter, STAND, TUNING, type Effect, type Ring, type Target, type Vec } from './round.ts';
import { FIRM, FULL, reach, tire } from './nerve.ts';
import { density, shooterOf, type Shooter, type ShooterId } from './shooters.ts';

/**
 * Regras da partida, ditadas por Vinicius. Sem dependência de tela.
 * Uma partida é inteiramente definida por semente, aposta, jogadeira de cada um (`kit`) e lista de tecos (`log`): quem receber isso vê o mesmo jogo.
 */
/** O máximo que cada um põe no círculo. O saquinho de cada um fica fora da partida: ver purse.ts. */
export const MOST = 7;
export type Marble = { id: number; radius: number; x: number; z: number; place: 'ring' | 'bag'; /** de quem é agora, quando saiu do círculo */ holder: number; /** ganha nesta partida */ won: boolean };
/**
 * Chance a mais de quem está perdendo no fim (pedido de Vinicius: no código, sem aparecer na tela e nem sempre).
 *
 * Quem: o fim começa na primeira vez que restam até `left` burquinhas no círculo. Quem está atrás nesse momento é o único que
 * pode receber ajuda, e só enquanto continuar atrás. Empatado ou na frente, nada. É sempre a mesma pessoa de propósito: ajudar
 * quem estivesse atrás a cada teco ajudava os dois por igual e quase não criava virada.
 * Quando: em `chance` dos tecos dele, num sorteio feito com a semente da partida e o número do teco.
 * Como: se o teco já ia passar a até `near` graus de um alvo e mesmo assim daria errado, a mira sai com um desvio de até `cap`
 * graus que daria certo, se houver um entre os poucos que `aid` experimenta. Quem errou feio continua errando. Depois que a
 * bolinha sai da mão a física é a de sempre, e o teco de quem está na frente nunca é alterado.
 * Repetição: o desvio vai para o `log` (`Shot.aid`), e `replay` usa o valor gravado, mesmo que esta constante mude depois.
 * O jogo não tem texto sobre isso. Medições em AGENTS.md; regras em checks/street-aid.test.ts. `on: false` desliga tudo.
 * Desligada em 25/12/2026: com "acertou o rival, leva tudo", quem está atrás já vira metade das vezes sem ajuda.
 */
export const AID = { on: false, left: 3, chance: .7, near: 3, cap: 1, steps: 450 };
const DEG = Math.PI / 180, round4 = (v: number) => Math.round(v * 1e4) / 1e4, round3 = (v: number) => Math.round(v * 1e3) / 1e3;
export type Shot = { angle: number; power: number; /** Mão Firme */ firm?: true; /** jogado de pé */ up?: true; /** pegada com efeito */ grip?: Exclude<Effect, 'reto'>; /** desvio (rad) da chance a mais; ver AID */ aid?: number };
export type Fact = { event: 'timeout' | 'leave' | 'end'; player?: number };
export type MatchEvent = Shot | Fact;
export type Snapshot = {
  seed: number; stake: number; ring: Ring; players: number; kit: ShooterId[]; online: boolean;
  help: typeof AID; phase: Match['phase']; who: number; marbles: Marble[];
  rest: Match['rest']; focus: number[]; tired: number[]; turns: number[];
  log: MatchEvent[]; firm: boolean; late: boolean; behind: number; ids: number[];
  tries: (number | null)[]; haul: number; random: number; departed: number[]; hitThisTurn: number[];
  flight?: { before: Snapshot; ticks: number; shot: Shot };
};
export type Outcome = {
  kind: 'order' | 'again' | 'pass' | 'inside' | 'end'; who: number;
  taken: number; stolen: number; returned: number;
  /** Tocou a jogadeira de um rival que não tinha nada a perder: não conta como acerto. */
  bare: boolean;
  /** Rival empurrado para dentro do círculo: volta para a linha e devolve `sent` burquinhas. */
  sunk: boolean; sent: number;
  /** Este teco encheu a barra da Mão Firme, ou esvaziou a do rival. */
  ready: boolean; broke: boolean;
  /** Quem joga em seguida. No tira-início: a quantos cm da borda do círculo parou (negativo: dentro) e, depois do último, quem começa a partida. */
  next: number; gap?: number; first?: number;
};

export class Match {
  readonly marbles: Marble[] = [];
  readonly log: MatchEvent[] = [];
  readonly departed: number[] = [];
  private flightStart?: Snapshot;
  /** Onde cada jogadeira parou; null = atrás da linha. */
  readonly rest: ({ x: number; z: number } | null)[];
  /** Barra da Mão Firme de cada um, de 0 a FULL. */
  readonly focus: number[];
  /** Cansaço da mão de cada um; ver TIRE. */
  readonly tired: number[];
  /** Ordem da vez, decidida no tira-início. */
  turns: number[];
  phase: 'order' | 'play' | 'end' = 'order'; who = 0;
  private firm = false;
  /** O fim da partida já começou, e quem estava atrás nesse momento (-1: ninguém ainda). Ver AID. */
  private late = false; private behind = -1;
  round?: Round; ids: number[] = [];
  private tries: number[] = [];
  /** Quantas burquinhas quem joga ganhou desde que recebeu a vez, do círculo ou do rival. */
  private haul = 0; private hitThisTurn: number[] = [];
  private random: ReturnType<typeof dice>;
  readonly seed: number; readonly stake: number; readonly ring: Ring; readonly players: number; private readonly help: typeof AID;
  /** Jogadeira escolhida por cada um. */
  readonly online: boolean; readonly kit: ShooterId[]; private readonly shooters: Shooter[];

  constructor(seed: number, stake: number, ring: Ring, players = 2, help = AID, kit: ShooterId[] = [], online = false) {
    this.shooters = Array.from({ length: players }, (_, p) => shooterOf(kit[p])); this.kit = this.shooters.map(s => s.id);
    this.online = online; this.seed = seed; this.help = online ? { ...help, on: false } : help; this.stake = stake; this.ring = ring; this.players = players; this.random = dice(seed);
    this.rest = Array(players).fill(null); this.focus = Array(players).fill(0); this.tired = Array(players).fill(0); this.turns = this.rest.map((_, p) => p);
    // O mesmo sorteio de tamanhos para todos: ninguém começa em vantagem.
    const sizes = Array.from({ length: stake }, () => drawSize(this.random));
    for (let p = 0; p < players; p++) sizes.forEach(radius => this.marbles.push({ id: this.marbles.length, radius, x: 0, z: 0, place: 'ring', holder: p, won: false }));
    this.spread(this.inRing);
  }
  get inRing() { return this.marbles.filter(m => m.place === 'ring'); }
  /** Quantas ganhou nesta partida e ainda tem: é o placar. */
  total(player: number) { return this.marbles.filter(m => m.place === 'bag' && m.holder === player).length; }
  /** Quanto o saquinho deste jogador muda no fim: o que ganhou, menos o que apostou. O que sobrou no círculo volta para quem pôs. */
  gain(player: number) { return this.total(player) + this.inRing.filter(m => Math.floor(m.id / this.stake) === player).length - this.stake; }
  get winner() { const t = this.rest.map((_, p) => this.departed.includes(p) ? -1 : this.total(p)), best = Math.max(...t), top = t.flatMap((v, p) => v === best && !this.departed.includes(p) ? [p] : []); return top.length === 1 ? top[0] : -1; }
  /** Bolinhas no chão além da jogadeira da vez. */
  others(): Target[] { return [...this.rivals().map(p => { const b = this.shooters[p].body; return { ...this.rest[p]!, radius: b.radius, heavy: density(b), glide: b.glide }; }), ...this.inRing.map(({ x, z, radius }) => ({ x, z, radius }))]; }
  private rivals() { return this.rest.flatMap((r, p) => r && p !== this.who && !this.departed.includes(p) ? [p] : []); }
  /** Jogadeira de quem está jogando, ou de `p`. */
  shooter(p = this.who) { return this.shooters[p]; }
  spot() { return this.rest[this.who] ?? LINE; }
  /** Centro da burquinha na mão, para esta direção de mira. */
  from(angle: number, standing = false): Vec { const { x, z } = this.spot(); return { x, y: GRIP + height(x, z) + (standing ? STAND.hand : lift(x, z, angle, this.others())), z }; }

  get canFirm() { return this.phase === 'play' && this.focus[this.who] >= FULL; }
  /** Desvio da mira (rad) para este teco, ou 0 quando não há ajuda. Ver AID. Só olha a partida, não muda nada nela. */
  aid(angle: number, power: number, firm = false, standing = false, effect: Effect = 'reto') {
    const { on, chance, near, cap, steps: budget } = this.help, who = this.who, mine = this.total(who), best = Math.max(...this.rest.map((_, p) => p === who ? 0 : this.total(p)));
    if (!on || who !== this.behind || mine >= best || dice(this.seed ^ Math.imul(this.log.length + 1, 0x9e3779b1))() >= chance) return 0;
    // Tirar burquinha só ajuda quem ainda pode passar o rival tirando; para os outros, esvaziar o círculo apressa a derrota.
    const shot = round4(angle), ring = this.inRing, s = this.spot(), bow = effect === 'direita' ? 1 : effect === 'esquerda' ? -1 : 0, open = mine + ring.length > best, rivals = this.rivals();
    let off = Infinity, span = 0;
    for (const t of [...(open ? ring : []), ...rivals.map(p => this.rest[p]!)]) { const x = t.x - s.x, z = t.z - s.z, to = atan2(x, -z) - bow * asin(Math.min(.9, EFFECT.bend * this.shooter().body.effect * hypot(x, z) / 2)) - shot, d = atan2(sin(to), cos(to)); if (Math.abs(d) < Math.abs(off)) { off = d; span = hypot(x, z); } }
    if (Math.abs(off) > near * DEG) return 0;
    // Experimenta o teco como veio e, se der errado, no rumo do alvo e meio caminho para cada lado.
    // O limite de passos (e não de tempo, para dar igual em qualquer aparelho) evita que a conta apareça como uma travada na hora de soltar.
    firm &&= this.canFirm; const most = cap * DEG, force = round3(Math.min(power, this.limit(firm))); let steps = budget;
    for (const turn of [0, Math.max(-most, Math.min(most, off)), most / 2, -most / 2].map(round4)) {
      const r = this.launch(shot + turn, force, firm, standing, effect), inside = (i: number) => { const p = r.position(i); return hypot(p.x - this.ring.x, p.z - this.ring.z) <= this.ring.radius; };
      const won = () => rivals.some((p, i) => r.touched.has(i + 1) && this.spoils(p).length) || open && r.out.some((o, i) => o && i > rivals.length);
      for (let n = 0; r.running && n < 300 && steps; n++, steps--) { // basta ver até a jogadeira deixar o alvo e o círculo para trás, com o resto decidido
        r.step(); if (r.ticks % 12) continue; const p = r.position(0), v = r.bodies[0].linvel(), x = p.x - this.ring.x, z = p.z - this.ring.z;
        if (hypot(x, z) > this.ring.radius + 4 && x * v.x + z * v.z > 0 && (won() || hypot(p.x - s.x, p.z - s.z) > span + 15 && r.bodies.every((_, i) => !i || !r.speed(i)))) break;
      }
      const good = !inside(0) && (won() || rivals.some((_, i) => inside(i + 1))); r.free();
      if (good) return turn; if (!steps) break;
    }
    return 0;
  }
  /** A maior força de quem joga agora. A Mão Firme não sente cansaço. */
  limit(firm = false) { return firm && this.canFirm ? 1 : reach(this.tired[this.who]); }
  /** Refaz um teco do `log` exatamente como foi, sem sortear a ajuda de novo. */
  replay(s: Shot) { return this.fire(s.angle, s.power, s.firm, s.up, s.grip, s.aid ?? 0); }
  /** Retrato JSON sem WASM: no meio do teco refaz a trajetória a partir do estado anterior. */
  save(): Snapshot {
    const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
    const out: Snapshot = { seed: this.seed, stake: this.stake, ring: this.ring, players: this.players, kit: this.kit,
      online: this.online, help: this.help, phase: this.phase, who: this.who, marbles: this.marbles, rest: this.rest,
      focus: this.focus, tired: this.tired, turns: this.turns, log: this.log, firm: this.firm, late: this.late,
      behind: this.behind, ids: this.ids, tries: this.tries.map(v => Number.isFinite(v) ? v : null), haul: this.haul,
      random: this.random.save(), departed: this.departed, hitThisTurn: this.hitThisTurn };
    if (this.round && this.flightStart) out.flight = { before: this.flightStart, ticks: this.round.ticks, shot: this.log.at(-1) as Shot };
    return clone(out);
  }
  static load(s: Snapshot): Match {
    if (s.flight) {
      const m = Match.load(s.flight.before); const r = m.replay(s.flight.shot);
      for (let i = 0; i < s.flight.ticks && r.running; i++) r.step();
      return m;
    }
    const m = new Match(s.seed, s.stake, s.ring, s.players, s.help, s.kit, s.online);
    const copy = <T>(dest: T[], values: T[]) => dest.splice(0, dest.length, ...structuredClone(values));
    copy(m.marbles, s.marbles); copy(m.rest, s.rest); copy(m.focus, s.focus); copy(m.tired, s.tired);
    copy(m.log, s.log); copy(m.departed, s.departed); m.turns = [...s.turns]; m.ids = [...s.ids];
    m.phase = s.phase; m.who = s.who; m.firm = s.firm; m.late = s.late; m.behind = s.behind;
    m.tries = s.tries.map(v => v === null ? Infinity : v); m.haul = s.haul; m.hitThisTurn = [...s.hitThisTurn]; m.random.load(s.random);
    return m;
  }
  summary(): string {
    // Hash curto apenas para detectar desvio, não serve para autenticar.
    let hash = 2166136261;
    const s = JSON.stringify(this.save());
    for (let i = 0; i < s.length; i++) hash = Math.imul(hash ^ s.charCodeAt(i), 16777619);
    return (hash >>> 0).toString(16).padStart(8, '0');
  }
  apply(event: MatchEvent) {
    if (!('event' in event)) return this.replay(event);
    if (event.event === 'timeout') this.timeout();
    else if (event.event === 'leave') this.leave(event.player!);
    else this.close();
  }
  private orderNext() {
    const next = this.turns.find(p => p > this.who && !this.departed.includes(p));
    if (next !== undefined) { this.who = next; return undefined; }
    this.turns = this.turns.filter(p => !this.departed.includes(p)).sort((a, b) => this.tries[a] === this.tries[b] ? a - b : this.tries[a] - this.tries[b]);
    this.who = this.turns[0]; this.phase = this.turns.length > 1 ? 'play' : 'end'; return this.who;
  }
  private passTurn() {
    const index = this.turns.indexOf(this.who);
    if (this.turns.length) this.who = this.turns[(index + 1) % this.turns.length];
    this.haul = 0; this.hitThisTurn = [];
  }
  timeout() {
    if (this.round || this.phase === 'end') return;
    this.log.push({ event: 'timeout', player: this.who });
    if (this.phase === 'order') { this.tries[this.who] = Infinity; this.rest[this.who] = null; this.orderNext(); }
    else this.passTurn();
  }
  leave(player: number) {
    if (this.round || this.phase === 'end' || !Number.isInteger(player) || player < 0 || player >= this.players || this.departed.includes(player)) return;
    this.log.push({ event: 'leave', player }); this.departed.push(player); this.rest[player] = null; this.focus[player] = 0;
    const back = this.spoils(player); back.forEach(m => { m.place = 'ring'; m.won = false; }); if (back.length) this.spread(back);
    if (this.turns.length <= 2) { this.turns = this.turns.filter(p => p !== player); this.phase = 'end'; if (this.turns.length) this.who = this.turns[0]; return; }
    if (this.phase === 'order') { this.tries[player] = Infinity; if (player === this.who) this.orderNext(); this.turns = this.turns.filter(p => p !== player); }
    else { if (player === this.who) this.passTurn(); this.turns = this.turns.filter(p => p !== player); }
  }
  private launch(angle: number, power: number, firm: boolean, standing: boolean, effect: Effect) {
    const body = this.shooter().body, from = this.from(angle, standing), r = new Round(from, body.radius, this.others(), this.ring, { ...TUNING, ...(firm && FIRM), heavy: density(body) * (firm ? FIRM.heavy : TUNING.heavy), glide: body.glide, effect: body.effect }); r.fire(from, angle, power, standing, effect); return r;
  }
  fire(angle: number, power: number, firm = false, standing = false, effect: Effect = 'reto', aid = this.aid(angle, power, firm, standing, effect)) {
    this.flightStart = this.save();
    firm &&= this.canFirm; this.firm = firm; power = Math.min(power, this.limit(firm)); if (firm) this.focus[this.who] = 0;
    // Arredondado para que o mesmo teco possa ser refeito a partir de um texto curto.
    const shot: Shot = { angle: round4(angle), power: round3(power), ...(firm && { firm }), ...(standing && { up: true }), ...(effect !== 'reto' && { grip: effect }), ...(aid && { aid }) }, rivals = this.rivals(), marbles = this.inRing;
    if (this.phase === 'play' && !firm) this.tired[this.who] = tire(this.tired[this.who], shot.power, standing);
    this.round = this.launch(shot.angle + aid, shot.power, firm, standing, effect); this.log.push(shot);
    /** Corpo da simulação → jogador (0…) ou burquinha (players + id). */
    this.ids = [this.who, ...rivals, ...marbles.map(m => this.players + m.id)]; return this.round;
  }
  /** Acabou o tempo: a partida termina como está. O que ficou no círculo não conta no placar; ver `gain`. O relógio é de quem chama. */
  close() { if (this.phase !== 'end') this.log.push({ event: 'end' }); this.phase = 'end'; }
  /** As burquinhas que este jogador ganhou na partida e ainda tem: é o que perde se acertarem a jogadeira dele. */
  private spoils(p: number) { return this.marbles.filter(m => m.place === 'bag' && m.won && m.holder === p); }
  settle(): Outcome {
    const round = this.round!, who = this.who, p = round.position(0), gap = hypot(p.x - this.ring.x, p.z - this.ring.z), inside = gap <= this.ring.radius, taken: Marble[] = [];
    let kind: Outcome['kind'], stolen = 0, touched = false, first: number | undefined; const fallen: number[] = [], hitRivals: number[] = [];
    this.round = undefined; this.flightStart = undefined;
    if (this.phase === 'order') {
      // Só decide a ordem: quem para mais perto do círculo começa. Ainda não se tira nem se mata, então tudo em que a jogadeira
      // bateu volta ao lugar. Cada um fica onde parou; quem parou dentro volta para a linha e joga por último.
      round.free(); this.rest[who] = inside ? null : this.clear(p.x, p.z); this.tries[who] = inside ? Infinity : gap; first = this.orderNext();
      return { kind: 'order', who, taken: 0, stolen, returned: 0, bare: false, sunk: false, sent: 0, ready: false, broke: false, next: this.who, gap: gap - this.ring.radius, first };
    }
    this.ids.forEach((id, body) => {
      if (!body) return; const at = round.position(body);
      if (id < this.players) { // jogadeira rival, talvez empurrada
        if (hypot(at.x - this.ring.x, at.z - this.ring.z) <= this.ring.radius) fallen.push(id); else this.rest[id] = { x: at.x, z: at.z };
        if (!round.touched.has(body)) return; touched = true; hitRivals.push(id);
        for (const m of this.spoils(id)) { m.holder = who; stolen++; }
      } else { const m = this.marbles[id - this.players]; if (round.out[body]) taken.push(m); else { m.x = at.x; m.z = at.z; } }
    });
    for (const m of taken) { m.place = 'bag'; m.holder = who; m.won = true; }
    this.haul += taken.length + stolen; this.hitThisTurn = [...new Set([...this.hitThisTurn, ...hitRivals])];
    round.free();
    if (inside) fallen.push(who); else this.rest[who] = { x: p.x, z: p.z };
    // Jogadeira dentro do círculo, por conta própria ou empurrada: devolve o que ainda tem de ganho e volta para a linha.
    // O roubo vem antes, então quem bate no rival e o empurra fica com as ganhas dele; só devolve ao círculo quem foi empurrado por outra burquinha.
    const back = this.marbles.filter(m => m.place === 'bag' && m.won && fallen.includes(m.holder)), returned = back.filter(m => m.holder === who).length, sent = back.length - returned;
    for (const p of fallen) this.rest[p] = null; back.forEach(m => { m.place = 'ring'; m.won = false; }); if (back.length) this.spread(back);
    kind = inside ? 'inside' : taken.length + stolen ? 'again' : 'pass';
    // Barra: um ponto por teco que tira algo (o próprio especial não conta); errar tira um, parar dentro zera.
    // Quem tira duas ou mais na mesma vez esvazia a do rival.
    const had = this.focus[who]; let broke = false;
    if (inside) this.focus[who] = 0; else if (kind === 'pass') this.focus[who] = Math.max(0, had - 1); else if (!this.firm) this.focus[who] = Math.min(FULL, had + 1);
    if (!inside && this.haul >= 2) this.focus.forEach((v, p) => { if (p !== who && v && (!this.online || this.hitThisTurn.includes(p))) { this.focus[p] = 0; broke = true; } });
    const ready = this.focus[who] === FULL && had < FULL;
    this.late ||= this.inRing.length <= this.help.left;
    if (this.late && this.behind < 0) { const t = this.rest.map((_, p) => this.total(p)), least = Math.min(...t); if (t.some(v => v > least)) this.behind = t.indexOf(least); }
    if (!this.inRing.length) { this.phase = 'end'; kind = 'end'; }
    else if (kind !== 'again') { this.passTurn(); }
    return { kind, who, taken: taken.length, stolen, returned, bare: touched && !stolen, sunk: fallen.some(p => p !== who), sent, ready, broke, next: this.who };
  }
  /** Lugar livre à mesma distância do círculo: no tira-início as jogadeiras batidas voltam, e a de agora pode ter parado em cima de uma. */
  private clear(x: number, z: number) {
    const r = this.shooter().body.radius, dx = x - this.ring.x, dz = z - this.ring.z;
    for (let i = 0; i < 120; i++) {
      const a = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * .03, c = cos(a), s = sin(a), at = { x: this.ring.x + dx * c - dz * s, z: this.ring.z + dx * s + dz * c };
      if (this.rivals().every(p => hypot(this.rest[p]!.x - at.x, this.rest[p]!.z - at.z) > r + this.shooters[p].body.radius + .2) && (!i || room(at.x, at.z) > r && solidStones.every(o => hypot(o.x - at.x, o.z - at.z) > o.size + r))) return at;
    }
    return { x, z };
  }
  private spread(list: Marble[]) {
    const fixed: Target[] = [...this.inRing.filter(m => !list.includes(m)), ...this.rest.flatMap((r, p) => r ? [{ ...r, radius: this.shooters[p].body.radius }] : [])];
    scatter(this.random, list.map(m => m.radius), this.ring, fixed).forEach((t, i) => { list[i].x = t.x; list[i].z = t.z; });
  }
}

