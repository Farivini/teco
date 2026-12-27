/** Mesa: transforma eventos em som, em blocos. É o que rodaria no worker do jogo. */
import { corda, fosforo, madeira, chocalho, rangido, Corpo, CAIXAS, sorteio } from './sintese.mjs';
import { Muro } from './muro.mjs';
export const NIVEL = { violao: 1.0, cavaco: .85, fosforo: 1.15, madeira: .72, chocalho: 2.1 };
export class Mesa {
  constructor(sr, op = {}) { this.sr = sr; this.r = sorteio(op.semente ?? 9); this.pend = []; this.pos = 0; this.ganho = op.ganho ?? .9; this.perto = op.perto; this.corpo = { violao: new Corpo(CAIXAS.violao.modos, CAIXAS.violao.direto, sr), cavaco: new Corpo(CAIXAS.cavaco.modos, CAIXAS.cavaco.direto, sr) }; this.muro = new Muro(sr, op.extra ?? 1); this.vozes = 0; this.notas = 0; }
  som(e) { const { sr, r } = this; this.notas++; switch (e.q) { case 'violao': case 'cavaco': return e.tipo === 'rangido' ? rangido(e.vel, sr, r) : corda({ ...e, inst: e.q }, sr, r); case 'fosforo': return fosforo(e.tipo, e.vel, sr, r); case 'madeira': return madeira(e.tipo, e.vel, sr, r); default: return chocalho(e.vel, e.longo, sr, r); } }
  /** Eventos precisam chegar em ordem de tempo e antes do bloco que os contém. */
  poe(evs) { for (const e of evs) this.pend.push({ e, i: Math.round(e.t * this.sr), s: null }); }
  bloco(n) {
    const b = { violao: new Float32Array(n), cavaco: new Float32Array(n), outros: new Float32Array(n) }, fim = this.pos + n, resta = []; this.vozes = 0;
    for (const p of this.pend) { if (p.i >= fim) { resta.push(p); continue; } p.s ??= this.som(p.e); this.vozes++; const g = NIVEL[p.e.q], d = b[p.e.q] ?? b.outros, a = Math.max(0, p.i - this.pos), z = Math.min(n, p.i + p.s.length - this.pos), o = this.pos - p.i; for (let i = a; i < z; i++) d[i] += p.s[i + o] * g; if (p.i + p.s.length > fim) resta.push(p); }
    this.pend = resta; const seco = b.outros; this.corpo.violao.passa(b.violao, seco); this.corpo.cavaco.passa(b.cavaco, seco); const L = new Float32Array(n), R = new Float32Array(n); if (this.perto) { L.set(seco); R.set(seco); } else this.muro.passa(seco, L, R); for (let i = 0; i < n; i++) { L[i] *= this.ganho; R[i] *= this.ganho; } this.pos = fim; return [L, R];
  }
}
