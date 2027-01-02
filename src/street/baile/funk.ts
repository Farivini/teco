/**
 * Funk carioca de baile antigo, sem voz: bateria eletrônica, atabaque, grave e um tema de sintetizador, tudo calculado.
 * A levada é a do gênero (caixa em 3-3-4, grave junto do bumbo); tema, baixo e forma são sorteados por regras, sem trecho de gravação nenhuma.
 * Roda no worker e também nos testes, sem navegador.
 */
import { Gente, Rua, sorteio, type Sorteio } from './rua.ts';
export const TAXA = 24000, BLOCO = 60000;
const TAU = Math.PI * 2, hz = (m: number) => 440 * 2 ** ((m - 69) / 12), SR = TAXA;
/** Volume do baile e do murmúrio, calibrados por medida. */
const MUSICA = .46, MURMURIO = .0224;

// ---------- instrumentos ----------
const som = (dur: number, f: (t: number, i: number) => number) => { const n = Math.ceil(dur * SR), fim = Math.round(.004 * SR); return Float32Array.from({ length: n }, (_, i) => f(i / SR, i) * Math.min(1, (n - i) / fim)); };
/** Chiado que passa só na faixa pedida. */
function chiado(r: Sorteio, f: number, q: number) { let lo = 0, bo = 0; const k = 2 * Math.sin(Math.PI * Math.min(f, SR * .16) / SR); return () => { const x = r() * 2 - 1; lo += k * bo; const hi = x - lo - bo / q; bo += k * hi; return bo; }; }
function kit(r: Sorteio) {
  const grave = (dur: number, f0: number, f1: number, cai: number, seca: number) => { let w = 0; return som(dur, t => { w += TAU * (f1 + (f0 - f1) * Math.exp(-t / cai)) / SR; return Math.tanh(2.6 * Math.sin(w) * Math.exp(-t / seca)) * .9; }); };
  const pele = (f0: number, f1: number, seca: number, tapa: number) => { let w = 0; const c = chiado(r, 1700, 1.2); return som(seca * 5, t => { w += TAU * (f1 + (f0 - f1) * Math.exp(-t / .018)) / SR; return Math.sin(w) * Math.exp(-t / seca) * .8 + c() * Math.exp(-t / .012) * tapa; }); };
  const metal = (seca: number) => { const c = chiado(r, 3800, 1.5); return som(seca * 5, t => { let s = 0; for (const f of [2050, 3040, 3690, 5220]) s += Math.sign(Math.sin(TAU * f * t)); return (s * .07 + c() * .9) * Math.exp(-t / seca); }); };
  const caixa = (() => { const c = chiado(r, 2400, .8); return som(.34, t => Math.tanh(1.6 * (Math.sin(TAU * 186 * t + 2 * Math.exp(-t / .01)) * Math.exp(-t / .055) * .75 + Math.sin(TAU * 332 * t) * Math.exp(-t / .03) * .4 + c() * Math.exp(-t / .085) * 1.1))); })();
  const palma = (() => { const c = chiado(r, 1250, 1.6); return som(.3, t => c() * (t < .03 ? Math.exp(-(t % .0105) / .0042) : Math.exp(-(t - .03) / .07)) * 1.5); })();
  return { bumbo: grave(.42, 210, 52, .028, .15), caixa, palma, chimbal: metal(.018), aberto: metal(.09), conga: pele(365, 292, .075, .5), tumba: pele(232, 186, .12, .3), tapa: pele(520, 410, .03, 1.1), virada: pele(176, 118, .16, .35) } as const;
}
type Peca = keyof ReturnType<typeof kit>;
/** Grave de bateria eletrônica afinado, com harmônicos para aparecer também no alto-falante pequeno. */
function baixo(m: number, dur: number) { const f = hz(m); let w = 0; return som(dur, t => { w += f * (1 + .35 * Math.exp(-t / .012)) / SR; const x = Math.sin(TAU * w) + .45 * Math.sin(TAU * 2 * w) + .22 * Math.sin(TAU * 3 * w); return Math.tanh(1.7 * x) * .62 * Math.min(1, t / .003) * Math.exp(-t / (dur * .75)); }); }
type Timbre = 'metais' | 'sino' | 'apito';
/** A voz do tema. Soma só os harmônicos que cabem na taxa, para não apitar torto. */
function tema(m: number, dur: number, timbre: Timbre) {
  const f = hz(m), n = Math.min(timbre === 'metais' ? 14 : 9, Math.floor(SR * .42 / f));
  if (timbre === 'sino') return som(Math.max(.26, dur), t => { let s = 0; for (const [k, g] of [[1, 1], [1.5, .7], [2.98, .35], [4.5, .2]]) if (f * k < SR * .42) s += g * Math.sin(TAU * f * k * t) * Math.exp(-t * (5 + 4 * k)); return Math.tanh(s) * .55; });
  return som(dur + .05, t => { const solta = t > dur ? Math.exp(-(t - dur) / .012) : 1, treme = timbre === 'apito' && t > .12 ? .006 * Math.sin(TAU * 5.6 * t) : 0, abre = timbre === 'metais' ? .35 + .65 * Math.exp(-t / .09) : .4; let s = 0;
    for (let k = 1; k <= n; k += timbre === 'apito' ? 2 : 1) { const g = Math.exp(-(k - 1) * (1 - abre) * .55) / k; s += g * (timbre === 'metais' ? Math.sin(TAU * f * k * 1.003 * t) + Math.sin(TAU * f * k * .997 * t + k) : 1.5 * Math.sin(TAU * f * k * t + treme * k * 12)); }
    return s * .3 * Math.min(1, t / .006) * solta * Math.exp(-t / .5); });
}

// ---------- levadas: 16 semicolcheias, de 0 a 9 ----------
type Levada = Partial<Record<Peca, string>>;
/** A primeira é a eletrônica seca do começo; as outras, com atabaque. Cada música usa duas. */
const LEVADAS: Levada[] = [
  { bumbo: '9000006000900000', caixa: '0000900000009000', chimbal: '5030503050305030', conga: '0000000500050050' },
  { bumbo: '9000000090000000', caixa: '0008008000800900', chimbal: '3030303030303030', tumba: '7000500050070000', conga: '0005005000600505' },
  { bumbo: '9000000600900000', palma: '0009000900009000', conga: '0060030600600306', tumba: '5000000050000050', chimbal: '4020402040204020' },
  { bumbo: '9008000090080000', palma: '0000009000009000', tapa: '0007000000070070', tumba: '6000060060000600', chimbal: '3033303330333033' },
];
const VIRADAS: Levada[] = [
  { bumbo: '9000000000000000', caixa: '0000000050607089', virada: '0070070070000000' },
  { conga: '0000700770770000', tapa: '0000000000007777', bumbo: '9000900000000000' },
  { palma: '0009009000909090', bumbo: '9000000090000000' },
  { virada: '9009009000000000', caixa: '0000000000909999' },
];
const MENOR = [0, 2, 3, 5, 7, 8, 10], PENTA = [0, 3, 5, 7, 10];
type Parte = 'entra' | 'levada' | 'tema' | 'atabaque' | 'grave' | 'cheio';
type Evento = { i: number; s: Float32Array; g: number };
/** O DJ: forma, baixo e tema de uma música depois da outra, emendadas como num baile. */
class Baile {
  i = 0; private r: Sorteio; private pecas; private plano: Parte[] = []; private tom = 33; private bpm = 130; private pares: Levada[] = []; private timbre: Timbre = 'metais'; private ant = ''; private linha: [number, number, number][] = []; private frase: [number, number, number][][] = []; private guarda = new Map<string, Float32Array>();
  constructor(semente: number) { this.r = sorteio(semente ^ 0x5eed); this.pecas = kit(this.r); }
  private nova() {
    const { r } = this; let t: number, v: Timbre; do t = r.um([31, 33, 34, 36, 38]); while (t === this.tom); do v = r.um<Timbre>(['metais', 'sino', 'apito']); while (v === this.timbre); this.tom = t; this.timbre = v; this.bpm = Math.round(r.entre(126, 133)); this.guarda.clear();
    this.pares = [LEVADAS[r.um([0, 0, 2])], LEVADAS[r.um([1, 1, 3])]];
    // baixo: pisa no tempo um e acompanha a caixa; a segunda casa responde
    const passos = r.um([[0, 3, 6, 10, 12], [0, 3, 8, 11, 14], [0, 6, 7, 10, 14], [0, 3, 6, 8, 14]]); this.linha = [0, 1].flatMap(c => passos.map((p, k): [number, number, number] => [c * 16 + p, k && r() < .5 ? r.um(c ? [-2, 3, 5] : [0, 3, 7]) : 0, r.um([1.6, 2.2, 2.8])]));
    // tema: uma chamada de dois compassos, repetida, e uma resposta que fecha na tônica
    const ritmo = () => { const o = r.um([[0, 3, 6, 10, 12], [0, 2, 3, 6, 8, 11], [0, 3, 6, 7, 10, 14], [2, 3, 6, 8, 10, 11]]); return [...o, ...o.filter(() => r() < .7).map(p => p + 16)]; };
    const canta = (fecha: boolean) => { let g = r.um([0, 2, 3]); const pos = ritmo(); return pos.map((p, k): [number, number, number] => { if (k) g = Math.max(-2, Math.min(7, g + r.um([0, 0, 1, -1, 1, -1, 2, -2]))); if (fecha && k === pos.length - 1) g = 0; const n = ((g % 5) + 5) % 5; return [p, PENTA[n] + 12 * Math.floor(g / 5), Math.min(3.5, (pos[k + 1] ?? p + 4) - p) * .8]; }); };
    const a = canta(false), b = canta(true); this.frase = [a, a, r() < .5 ? a : canta(false), b];
    const meio = r.um<Parte[]>([['levada', 'tema', 'atabaque', 'cheio'], ['tema', 'levada', 'grave', 'cheio', 'atabaque'], ['levada', 'grave', 'tema', 'atabaque', 'cheio']]); this.plano = ['entra', ...meio, r.um<Parte>(['levada', 'atabaque'])];
  }
  private nota(chave: string, faz: () => Float32Array) { let s = this.guarda.get(chave); if (!s) this.guarda.set(chave, s = faz()); return s; }
  /** Próximo trecho, de quatro ou oito compassos. */
  proximo(): Evento[] {
    if (!this.plano.length) this.nova(); const { r } = this, parte = this.plano.shift()!, n = parte === 'entra' || parte === 'grave' ? 4 : 8, semi = 15 / this.bpm * SR, ev: Evento[] = [], põe = (p: number, s: Float32Array, g: number) => ev.push({ i: Math.round(this.i + p * semi), s, g });
    const par = parte === 'atabaque' || parte === 'cheio' ? 1 : 0;
    for (let c = 0; c < n; c++) {
      const fim = c === n - 1, l = fim ? this.vira() : this.pares[par];
      for (const [q, s] of Object.entries(l) as [Peca, string][]) { if (parte === 'grave' && q !== 'bumbo' && q !== 'palma' && !fim) continue; for (let p = 0; p < 16; p++) { const v = +s[p] / 9; if (v) põe(c * 16 + p, this.pecas[q], v * NIVEL[q] * r.entre(.9, 1.06)); } }
      if (!fim && par && r() < .4) põe(c * 16 + r.um([5, 9, 15]), this.pecas.conga, .3); if (c % 4 === 0 && parte !== 'grave') põe(c * 16 + 2, this.pecas.aberto, .2);
      if (parte !== 'entra' && !fim) for (const [p, d, dur] of this.linha) if (p >> 4 === c % 2) põe(c * 16 + (p & 15), this.nota(`b${d}:${dur}`, () => baixo(this.tom + d + (this.tom + d < 33 ? 12 : 0), dur * semi / SR)), .42);
      if ((parte === 'tema' || parte === 'cheio') && !(fim && parte === 'cheio')) for (const [p, d, dur] of this.frase[(c >> 1) % 4]) if (p >> 4 === c % 2) põe(c * 16 + (p & 15), this.nota(`t${d}:${dur}`, () => tema(this.tom + 36 + d, dur * semi / SR, this.timbre)), .56);
      // pancada de metais no começo de cada quatro: um acorde curto, só nas partes sem tema
      if (c % 4 === 0 && parte === 'levada') for (const d of [0, 2, 4]) põe(c * 16, this.nota(`p${d}`, () => tema(this.tom + 24 + MENOR[d], .22, 'metais')), .4);
    }
    this.i += Math.round(n * 16 * semi); return ev;
  }
  private vira() { let v: Levada; do v = this.r.um(VIRADAS); while (JSON.stringify(v) === this.ant); this.ant = JSON.stringify(v); return v; }
}
const NIVEL: Record<Peca, number> = { bumbo: .9, caixa: .9, palma: 1.1, chimbal: .24, aberto: .34, conga: .85, tumba: .8, tapa: .8, virada: .85 };

/** O baile inteiro em blocos: compõe, toca, junta o povo e leva para a rua. */
export class Banda {
  private baile; private pend: Evento[] = []; private pos = 0; private gente; private rua; private op: { musica?: boolean; gente?: boolean };
  constructor(semente: number, op: { musica?: boolean; gente?: boolean } = {}) { this.op = op; this.baile = new Baile(semente); this.gente = new Gente(TAXA, sorteio(semente ^ 0x6e7)); this.rua = new Rua(TAXA, BLOCO, sorteio(21)); }
  /** O som na caixa, antes de atravessar a rua. */
  seco() {
    const n = BLOCO, fim = this.pos + n, out = new Float32Array(n); while (this.baile.i < fim + TAXA) this.pend.push(...this.baile.proximo());
    this.pend = this.pend.filter(({ i, s, g }) => { const a = Math.max(0, i - this.pos), z = Math.min(n, i + s.length - this.pos), o = this.pos - i; for (let j = a; j < z; j++) out[j] += s[j + o] * g; return i + s.length > fim; });
    this.pos = fim; for (let i = 0; i < n; i++) out[i] = Math.tanh(out[i] * .8); return out; // caixa no talo: as pancadas se espremem
  }
  bloco() { const x = this.seco(), fala = this.gente.bloco(BLOCO), m = this.op.musica === false ? 0 : MUSICA, g = this.op.gente === false ? 0 : MURMURIO; for (let i = 0; i < BLOCO; i++) x[i] = x[i] * m + fala[i] * g; return this.rua.passa(x); }
}
