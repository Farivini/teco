/** O que o muro e a rua fazem com o som. A curva vem da geometria (difração por cima do muro, Maekawa/Kurze–Anderson), não de um passa-baixas no palpite. */
import { sorteio } from './sintese.mjs';
const C = 344, TAU = Math.PI * 2;
export const GEOMETRIA = { fonte: [4, .75], muro: 2.1, ouvido: [3.2, .9] }; // [distância ao muro, altura] em metros
export function difracao(f, g = GEOMETRIA) {
  const a = Math.hypot(g.fonte[0], g.muro - g.fonte[1]), b = Math.hypot(g.ouvido[0], g.muro - g.ouvido[1]), d = Math.hypot(g.fonte[0] + g.ouvido[0], g.fonte[1] - g.ouvido[1]), N = 2 * (a + b - d) * f / C, s = Math.sqrt(TAU * N);
  return Math.min(25, 5 + 20 * Math.log10(s / Math.tanh(s)));
}
/** Resposta final em dB, relativa a 250 Hz: difração + um pouco de folha e distância nos agudos. `extra` é gosto, não física. */
export const curva = (f, extra = 1) => -(difracao(Math.max(40, f)) - difracao(250)) - extra * 10 * Math.log10(1 + (f / 3000) ** 2) - 10 * Math.log10(1 + (105 / Math.max(20, f)) ** 4);
/** Três seções de 1ª ordem (polo e zero) que seguem a curva; ajuste por busca, uma vez, na criação. Fase mínima, sem pré-eco e quase de graça. */
export function secoes(resp, sr) {
  const r = sorteio(3), fs = Array.from({ length: 28 }, (_, i) => 160 * (Math.min(9000, sr * .42) / 160) ** (i / 27)), alvo = fs.map(f => resp(f)), db = (P, f) => { const w = TAU * f / sr, c = Math.cos(w); let s = 0; for (let i = 0; i < 3; i++) { const p = P[i * 2], z = P[i * 2 + 1]; s += 10 * Math.log10((1 + z * z - 2 * z * c) / (1 + p * p - 2 * p * c)); } return s; };
  const erro = (P) => { const d = fs.map((f, i) => db(P, f) - alvo[i]), m = d.reduce((a, b) => a + b) / d.length; return [Math.max(...d.map(x => Math.abs(x - m))), m]; }; let P = [.93, .85, .7, .4, .3, -.2], [e, m] = erro(P), passo = .1;
  for (let k = 0; k < 4000; k++) { const Q = P.map(x => Math.max(-.95, Math.min(.985, x + r.g(passo)))), [f, n] = erro(Q); if (f < e) { e = f; m = n; P = Q; } else passo = Math.max(.002, passo * .9985); } return { P, ganho: 10 ** (-m / 20), erro: e };
}
export class Muro {
  constructor(sr, extra = 1) {
    const q = this.sec = secoes(f => curva(f, extra) + 10 * Math.log10(1 + (105 / f) ** 4), sr); this.st = new Float64Array(6);
    { const w = TAU * 105 / sr, al = Math.sin(w) / Math.SQRT2, a0 = 1 + al, c = Math.cos(w); this.hp = [(1 + c) / 2 / a0, -2 * c / a0, (1 - al) / a0]; this.hs = [0, 0, 0, 0]; }
    this.sr = sr; const r = sorteio(77), ms = (x) => Math.round(x / 1000 * sr);
    // Fachada do outro lado da rua, chão, quinas: poucos ecos soltos, lados diferentes. Rua aberta quase não tem cauda.
    this.tap = [[[0, .78], [ms(11), .17], [ms(37), .2], [ms(58), -.12], [ms(94), .075]], [[0, .62], [ms(14), .19], [ms(31), -.16], [ms(66), .15], [ms(103), .07]]];
    this.lin = new Float32Array(1 << 13); this.p = 0; this.fdn = [ms(29.7), ms(37.1), ms(43.7), ms(51.3)].map(n => ({ b: new Float32Array(n), i: 0, z: 0, g: 10 ** (-3 * n / sr / .42) }));
  }
  /** x mono entra, somado em eL/eR. */
  passa(x, eL, eR) {
    const { lin, fdn, st, hp } = this, [p0, z0, p1, z1, p2, z2] = this.sec.P, G = this.sec.ganho, n = x.length, M = lin.length - 1, dl = this.tap[0].map(t => t[0]), gl = this.tap[0].map(t => t[1]), dr = this.tap[1].map(t => t[0]), gr = this.tap[1].map(t => t[1]), [A, B, C2, D] = fdn, [h0, h1, h2] = hp; let p = this.p, [a, b, c, d, e, f] = st, [x1, x2, y1, y2] = this.hs;
    for (let i = 0; i < n; i++) {
      const v = x[i], y0 = h0 * (v - 2 * x1 + x2) - h1 * y1 - h2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y0;
      const u = y0 - z0 * a + p0 * b; a = y0; b = u; const w = u - z1 * c + p1 * d; c = u; d = w; const q = w - z2 * e + p2 * f; e = w; f = q; const y = q * G; lin[p & M] = y; let l = 0, r = 0; for (let k = 0; k < 5; k++) { l += lin[(p - dl[k]) & M] * gl[k]; r += lin[(p - dr[k]) & M] * gr[k]; } p++;
      const oa = A.b[A.i], ob = B.b[B.i], oc = C2.b[C2.i], od = D.b[D.i], s = (oa + ob + oc + od) * .5, k = y * .22;
      A.b[A.i] = A.z += .45 * ((k + oa - s) * A.g - A.z); if (++A.i === A.b.length) A.i = 0; B.b[B.i] = B.z += .45 * ((k + ob - s) * B.g - B.z); if (++B.i === B.b.length) B.i = 0; C2.b[C2.i] = C2.z += .45 * ((k + oc - s) * C2.g - C2.z); if (++C2.i === C2.b.length) C2.i = 0; D.b[D.i] = D.z += .45 * ((k + od - s) * D.g - D.z); if (++D.i === D.b.length) D.i = 0;
      eL[i] += l + (oa - oc) * .5; eR[i] += r + (ob - od) * .5;
    }
    st.set([a, b, c, d, e, f]); this.hs = [x1, x2, y1, y2]; this.p = (p & M) + M + 1;
  }
}
