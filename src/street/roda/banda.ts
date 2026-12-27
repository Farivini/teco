/** A roda inteira em blocos: compõe, toca, junta o bar e leva para a rua. Roda no worker e também nos testes, sem navegador. */
import { Roda } from './roda.ts';
import { corda, fosforo, madeira, chocalho, rangido, Corpo, CAIXAS, sorteio } from './sintese.ts';
import { Gente, Rua, type Sorteio } from './bar.ts';
type Evento = { t: number; q: string; tipo: string; vel: number; longo?: boolean };
export const TAXA = 24000, BLOCO = 60000;
const NIVEL: Record<string, number> = { violao: 1, cavaco: .85, fosforo: 1.15, madeira: .72, chocalho: 2.1 };
/** Volume da roda e do murmúrio. Calibrados por medida: na saída do jogo a roda fica perto de -29 dB e o murmúrio, 13 dB abaixo. */
const MUSICA = 0.773, MURMURIO = 0.0224;
export class Banda {
  private roda; private pend: { e: Evento; i: number; s?: Float32Array }[] = []; private pos = 0; private r: Sorteio; private corpo; private gente: Gente; private rua: Rua; private op: { musica?: boolean; gente?: boolean };
  constructor(semente: number, op: { musica?: boolean; gente?: boolean } = {}) {
    this.op = op; this.roda = new Roda(semente); this.r = sorteio(semente ^ 0x9e37) as Sorteio; this.gente = new Gente(TAXA, sorteio(semente ^ 0x6e7) as Sorteio); this.rua = new Rua(TAXA, BLOCO, sorteio(21) as Sorteio);
    this.corpo = { violao: new Corpo(CAIXAS.violao.modos, CAIXAS.violao.direto, TAXA), cavaco: new Corpo(CAIXAS.cavaco.modos, CAIXAS.cavaco.direto, TAXA) };
  }
  private som(e: Evento): Float32Array { const { r } = this; if (e.q === 'fosforo') return fosforo(e.tipo, e.vel, TAXA, r); if (e.q === 'madeira') return madeira(e.tipo, e.vel, TAXA, r); if (e.q === 'chocalho') return chocalho(e.vel, e.longo, TAXA, r); return e.tipo === 'rangido' ? rangido(e.vel, TAXA, r) : corda({ ...e, inst: e.q }, TAXA, r); }
  bloco() {
    const n = BLOCO, fim = this.pos + n, b: Record<string, Float32Array> = { violao: new Float32Array(n), cavaco: new Float32Array(n) }, seco = new Float32Array(n);
    while (this.roda.t < fim / TAXA + 1) for (const e of this.roda.proximo() as Evento[]) this.pend.push({ e, i: Math.round(e.t * TAXA) });
    this.pend = this.pend.filter(p => { if (p.i >= fim) return true; const s = p.s ??= this.som(p.e), g = NIVEL[p.e.q], d = b[p.e.q] ?? seco, z = Math.min(n, p.i + s.length - this.pos), o = this.pos - p.i; for (let i = Math.max(0, -o); i < z; i++) d[i] += s[i + o] * g; return p.i + s.length > fim; });
    this.corpo.violao.passa(b.violao, seco); this.corpo.cavaco.passa(b.cavaco, seco); const fala = this.gente.bloco(n), m = this.op.musica === false ? 0 : MUSICA, g = this.op.gente === false ? 0 : MURMURIO;
    for (let i = 0; i < n; i++) seco[i] = seco[i] * m + fala[i] * g; this.pos = fim; return this.rua.passa(seco);
  }
}
