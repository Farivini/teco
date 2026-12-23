import { height, lift, LINE } from './field.ts';
import { dice, drawSize, GRIP, Round, scatter, SHOOTER_RADIUS, STAND, TUNING, type Effect, type Ring, type Target, type Vec } from './round.ts';
import { FIRM, FULL } from './nerve.ts';

/**
 * Regras da partida, ditadas por Vinicius. Sem dependência de tela.
 * Uma partida é inteiramente definida por semente, aposta e lista de tecos (`log`): quem receber isso vê o mesmo jogo.
 */
export const BAG = 7;
export type Marble = { id: number; radius: number; x: number; z: number; place: 'ring' | 'bag'; /** de quem é agora, quando está no saquinho */ holder: number; /** ganha nesta partida */ won: boolean };
export type Shot = { angle: number; power: number; /** Mão Firme */ firm?: true; /** jogado de pé */ up?: true; /** pegada com efeito */ grip?: Exclude<Effect, 'reto'> };
export type Outcome = {
  kind: 'order' | 'again' | 'pass' | 'inside' | 'end'; who: number;
  taken: number; stolen: number; returned: number;
  /** Tocou a jogadeira de um rival que não tinha nada a perder: não conta como acerto. */
  bare: boolean;
  /** Rival empurrado para dentro do círculo: volta para a linha e devolve `sent` burquinhas. */
  sunk: boolean; sent: number;
  /** Este teco encheu a barra da Mão Firme, ou esvaziou a do rival. */
  ready: boolean; broke: boolean;
  /** Quem joga em seguida, e quem começa a partida quando o tira-início termina. */
  next: number; first?: number; /** começou por tirar mais (falso: por chegar mais perto) */ more?: boolean;
};

export class Match {
  readonly marbles: Marble[] = [];
  readonly log: Shot[] = [];
  /** Onde cada jogadeira parou; null = atrás da linha. */
  readonly rest: ({ x: number; z: number } | null)[];
  /** Barra da Mão Firme de cada um, de 0 a FULL. */
  readonly focus: number[];
  phase: 'order' | 'play' | 'end' = 'order'; who = 0;
  private firm = false;
  round?: Round; ids: number[] = [];
  private tries: { taken: number; gap: number }[] = [];
  /** O que cada um tirou na última vez que jogou. */
  private haul: Set<number>[];
  private random: () => number;
  readonly seed: number; readonly stake: number; readonly ring: Ring; readonly players: number;

  constructor(seed: number, stake: number, ring: Ring, players = 2) {
    this.seed = seed; this.stake = stake; this.ring = ring; this.players = players; this.random = dice(seed);
    this.rest = Array(players).fill(null); this.focus = Array(players).fill(0); this.haul = Array.from({ length: players }, () => new Set());
    // O mesmo sorteio de tamanhos para todos: ninguém começa em vantagem.
    const sizes = Array.from({ length: BAG }, () => drawSize(this.random));
    for (let p = 0; p < players; p++) sizes.forEach((radius, i) => this.marbles.push({ id: this.marbles.length, radius, x: 0, z: 0, place: i < stake ? 'ring' : 'bag', holder: p, won: false }));
    this.spread(this.inRing);
  }
  get inRing() { return this.marbles.filter(m => m.place === 'ring'); }
  total(player: number) { return this.marbles.filter(m => m.place === 'bag' && m.holder === player).length; }
  get winner() { const t = this.rest.map((_, p) => this.total(p)), best = Math.max(...t), top = t.flatMap((v, p) => v === best ? [p] : []); return top.length === 1 ? top[0] : -1; }
  /** Bolinhas no chão além da jogadeira da vez. */
  others(): Target[] { return [...this.rivals().map(p => ({ ...this.rest[p]!, radius: SHOOTER_RADIUS })), ...this.inRing.map(({ x, z, radius }) => ({ x, z, radius }))]; }
  private rivals() { return this.rest.flatMap((r, p) => r && p !== this.who ? [p] : []); }
  spot() { return this.rest[this.who] ?? LINE; }
  /** Centro da burquinha na mão, para esta direção de mira. */
  from(angle: number, standing = false): Vec { const { x, z } = this.spot(); return { x, y: GRIP + height(x, z) + (standing ? STAND.hand : lift(x, z, angle, this.others())), z }; }

  get canFirm() { return this.phase === 'play' && this.focus[this.who] >= FULL; }
  fire(angle: number, power: number, firm = false, standing = false, effect: Effect = 'reto') {
    firm &&= this.canFirm; this.firm = firm; if (firm) this.focus[this.who] = 0;
    // Arredondado para que o mesmo teco possa ser refeito a partir de um texto curto.
    const shot: Shot = { angle: Math.round(angle * 1e4) / 1e4, power: Math.round(power * 1e3) / 1e3, ...(firm && { firm }), ...(standing && { up: true }), ...(effect !== 'reto' && { grip: effect }) }, rivals = this.rivals(), marbles = this.inRing, from = this.from(shot.angle, standing);
    this.round = new Round(from, SHOOTER_RADIUS, this.others(), this.ring, firm ? { ...TUNING, ...FIRM } : TUNING); this.round.fire(from, shot.angle, shot.power, standing, effect); this.log.push(shot);
    /** Corpo da simulação → jogador (0…) ou burquinha (players + id). */
    this.ids = [this.who, ...rivals, ...marbles.map(m => this.players + m.id)]; return this.round;
  }
  settle(): Outcome {
    const round = this.round!, who = this.who, p = round.position(0), gap = Math.hypot(p.x - this.ring.x, p.z - this.ring.z), inside = gap <= this.ring.radius, taken: Marble[] = [];
    let kind: Outcome['kind'], stolen = 0, touched = false, first: number | undefined; const fallen: number[] = [];
    this.round = undefined;
    if (this.phase === 'order') {
      // Só decide a ordem: as burquinhas voltam ao lugar e as jogadeiras à linha.
      this.tries.push({ taken: round.count, gap }); kind = 'order';
      if (this.tries.length < this.players) this.who++;
      else { const t = this.tries; first = t.reduce((a, _, b) => t[b].taken > t[a].taken || t[b].taken === t[a].taken && t[b].gap < t[a].gap ? b : a, 0); this.who = first; this.phase = 'play'; }
      const count = round.count, more = first !== undefined && this.tries.every((t, p) => p === first || t.taken < this.tries[first!].taken); round.free(); return { kind, who, taken: count, stolen, returned: 0, bare: false, sunk: false, sent: 0, ready: false, broke: false, next: this.who, first, more };
    }
    this.ids.forEach((id, body) => {
      if (!body) return; const at = round.position(body);
      if (id < this.players) { // jogadeira rival, talvez empurrada
        if (Math.hypot(at.x - this.ring.x, at.z - this.ring.z) <= this.ring.radius) fallen.push(id); else this.rest[id] = { x: at.x, z: at.z };
        if (!round.touched.has(body)) return; touched = true;
        for (const m of this.haul[id]) { const marble = this.marbles[m]; if (marble.place === 'bag' && marble.holder === id && marble.won) { marble.holder = who; this.haul[who].add(m); stolen++; } this.haul[id].delete(m); }
      } else { const m = this.marbles[id - this.players]; if (round.out[body]) taken.push(m); else { m.x = at.x; m.z = at.z; } }
    });
    for (const m of taken) { m.place = 'bag'; m.holder = who; m.won = true; this.haul[who].add(m.id); }
    round.free();
    if (inside) fallen.push(who); else this.rest[who] = { x: p.x, z: p.z };
    // Jogadeira dentro do círculo, por conta própria ou empurrada: devolve o que ainda tem de ganho e volta para a linha.
    // O roubo vem antes, então quem empurrou fica com o que o rival tirou na rodada.
    const back = this.marbles.filter(m => m.place === 'bag' && m.won && fallen.includes(m.holder)), returned = back.filter(m => m.holder === who).length, sent = back.length - returned;
    for (const p of fallen) { this.rest[p] = null; this.haul[p].clear(); } back.forEach(m => { m.place = 'ring'; m.won = false; }); if (back.length) this.spread(back);
    kind = inside ? 'inside' : taken.length + stolen ? 'again' : 'pass';
    // Barra: um ponto por teco que tira algo (o próprio especial não conta); errar tira um, parar dentro zera.
    // Quem tira duas ou mais na mesma vez esvazia a do rival.
    const had = this.focus[who]; let broke = false;
    if (inside) this.focus[who] = 0; else if (kind === 'pass') this.focus[who] = Math.max(0, had - 1); else if (!this.firm) this.focus[who] = Math.min(FULL, had + 1);
    if (this.haul[who].size >= 2) this.focus.forEach((v, p) => { if (p !== who && v) { this.focus[p] = 0; broke = true; } });
    const ready = this.focus[who] === FULL && had < FULL;
    if (!this.inRing.length) { this.phase = 'end'; kind = 'end'; }
    else if (kind !== 'again') { this.who = (who + 1) % this.players; this.haul[this.who].clear(); }
    return { kind, who, taken: taken.length, stolen, returned, bare: touched && !stolen, sunk: fallen.some(p => p !== who), sent, ready, broke, next: this.who };
  }
  private spread(list: Marble[]) {
    const fixed: Target[] = [...this.inRing.filter(m => !list.includes(m)), ...this.rest.flatMap(r => r ? [{ ...r, radius: SHOOTER_RADIUS }] : [])];
    scatter(this.random, list.map(m => m.radius), this.ring, fixed).forEach((t, i) => { list[i].x = t.x; list[i].z = t.z; });
  }
}

