/**
 * O dedo na tela é o dedão da mão: puxar para trás arma, e há dois jeitos de soltar no mesmo gesto:
 * tirar o dedo, ou empurrar para a frente, como no teco de verdade. Voltar devagar continua diminuindo a força.
 * Distâncias em px de CSS, tempos em ms. Sem dependência de tela.
 */
export const PULL = {
  /** Recuo que começa a dar força, com folga para não piscar no limite. */ least: 24, slack: 4,
  /** Empurrão: velocidade mínima (px/ms) medida nesta janela, e avanço mínimo. O limite cresce com o recuo: com valor fixo, desistir de um recuo longo atiraria. */
  speed: (back: number) => Math.min(.75, Math.max(.3, back * .006)), window: 60, travel: 14,
  /** A força do empurrão é a do ponto mais recuado neste intervalo antes de ele começar. */ memory: 180,
  /** O limite de velocidade olha o ponto mais recuado deste intervalo: perto da origem, quem volta devagar de longe não atira. */ depth: 600,
  /** Folga lateral, em cone: o dedão anda em arco, e isso não pode mexer na mira. */ lane: (back: number) => Math.max(20, back * .3),
  /** Ao levantar, vale o que o dedo marcava antes: ele escorrega ao sair da tela. */ settle: 70,
};
type Sample = { t: number; x: number; back: number; power: number };
export class Pull {
  power = 0;
  /** Quanto o dedão está armado, de 0 a 1. Acompanha o dedo o tempo todo, inclusive no empurrão. */
  cock = 0;
  /** O dedo está empurrando para a frente agora; `power` fica no valor armado. */
  pushing = false;
  /** Desvio lateral (px) além da folga, para o ajuste fino da mira. O empurrão não o muda. */
  side = 0;
  private list: Sample[] = [];
  private held?: Sample;
  private readonly x: number; private readonly y: number; readonly reach: number;
  constructor(x: number, y: number, t: number, reach: number) { this.x = x; this.y = y; this.reach = reach; this.list.push({ t, x: 0, back: 0, power: 0 }); }

  /** Devolve verdadeiro quando o empurrão passou pela burquinha: é hora do teco, com o dedo ainda na tela. */
  move(x: number, y: number, t: number): boolean {
    const back = y - this.y, off = x - this.x, last = this.list.at(-1)!; if (t < last.t) return false;
    const dx = Math.sign(off) * Math.max(0, Math.abs(off) - PULL.lane(back)), least = PULL.least + (last.power ? -PULL.slack : PULL.slack), power = back < least ? 0 : .1 + .9 * Math.min(1, Math.max(0, (back - PULL.least) / (this.reach - PULL.least)));
    this.list.push({ t, x: dx, back, power }); while (this.list.length > 2 && this.list[1].t < t - PULL.depth) this.list.shift();
    this.cock = Math.min(1, Math.max(0, back / this.reach));
    // Dedo parado não gera eventos: onde ele estava num instante é o último ponto anterior a esse instante.
    const since = (ago: number) => { let i = this.list.length - 1; while (i > 0 && this.list[i].t > ago) i--; return i; }, start = t - PULL.window, from = this.list[since(start)], span = t - Math.max(from.t, start), fast = span > 0 && (from.back - back) / span >= PULL.speed(this.held?.back ?? Math.max(...this.list.map(s => s.back)));
    if (fast && !this.held) { const top = this.list.slice(since(start - PULL.memory)).reduce((a, s) => s.back >= a.back ? s : a); if (top.power && top.back - back >= PULL.travel) this.held = top; }
    else if (!fast && this.held && from.back - back < 2) this.held = undefined; // freou antes de chegar: volta a ser ajuste
    this.pushing = !!this.held; this.power = this.held?.power ?? power; this.side = (this.held ?? this.list.at(-1)!).x;
    return !!this.held && back <= this.held.back * .3;
  }
  /** A cada quadro: parado, o dedo não gera eventos, e é aqui que se nota que o empurrão parou no meio. Verdadeiro se a força mudou. */
  rest(now: number): boolean {
    const last = this.list.at(-1)!; if (!this.held || now - last.t < PULL.window * 1.5) return false;
    this.held = undefined; this.pushing = false; this.power = last.power; this.side = last.x; return true;
  }
  /** Tirou o dedo: verdadeiro se é teco, falso se desistiu. */
  up(x: number, y: number, t: number): boolean {
    if (this.move(x, y, t) || this.held) return true;
    const s = this.list.filter(s => s.t <= t - PULL.settle).at(-1); if (this.power && s?.power) { this.power = s.power; this.side = s.x; } return this.power > 0;
  }
}
