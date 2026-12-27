// @ts-nocheck — portado sem mudança do protótipo aprovado (reference/trilha/prototipo/sintese.mjs)
/** Cordas (Karplus–Strong estendido) e percussão, tudo calculado. Sem amostras, sem arquivos. */
export const sorteio = (seed) => { let a = seed >>> 0; const r = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.g = (sd = 1) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.2831853 * r()) * sd; r.entre = (a, b) => a + (b - a) * r(); r.um = (l) => l[Math.floor(r() * l.length)]; r.peso = (l, w) => { let s = 0; for (const x of w) s += x; let k = r() * s; for (let i = 0; i < l.length; i++) if ((k -= w[i]) < 0) return l[i]; return l[l.length - 1]; }; return r; };
export const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const TAU = Math.PI * 2;

/** Filtro de perda do laço: um polo, ajustado para dar T60 `t0` na fundamental e `t1` em `f1`. */
function perda(f0, t0, f1, t1, sr) {
  const G0 = 10 ** (-3 / (f0 * t0)), G1 = 10 ** (-3 / (f0 * t1)), mag = (a, f) => (1 - a) / Math.sqrt(1 + a * a - 2 * a * Math.cos(TAU * f / sr));
  let lo = 0, hi = .95; for (let i = 0; i < 40; i++) { const a = (lo + hi) / 2; if (mag(a, f1) / mag(a, f0) > G1 / G0) lo = a; else hi = a; }
  const a = lo, g = Math.min(.99995, G0 / mag(a, f0)), w = TAU * f0 / sr; return { a, g, atraso: Math.atan2(a * Math.sin(w), 1 - a * Math.cos(w)) / w };
}
/** Atraso de fase (amostras) de um passa-tudo de 1ª ordem (c + z^-1)/(1 + c z^-1). */
const atrasoAP = (c, f, sr) => { const w = TAU * f / sr; return (w - 2 * Math.atan2(c * Math.sin(w), 1 + c * Math.cos(w)) + 0) / w; };

export const INSTR = {
  // t0: sustentação da fundamental; t1/f1: dos agudos; w: largura do ataque (s); cor: corte do ataque; pos: posição do ataque; rig: rigidez
  violao: { t0: (m) => 2.6 - (m - 40) * .035, t1: .46, f1: 2600, w: .00062, cor: 2300, pos: .19, ruido: .22, rig: 0, unha: .09, tens: 5 },
  cavaco: { t0: (m) => 1.5 - (m - 62) * .022, t1: .42, f1: 5200, w: .00034, cor: 3000, pos: .13, ruido: .30, rig: -.16, unha: .16, tens: 7 },
};
/**
 * Uma nota de corda. o = { inst, midi, vel 0..1, dur s, art: 'solta'|'abafada'|'morta'|'arraste', de, cents }
 * Devolve Float32Array. Duas polarizações com desafino mínimo dão o decaimento em dois tempos.
 */
export function corda(o, sr, r) {
  const I = INSTR[o.inst], art = o.art ?? 'solta', v = Math.max(.05, Math.min(1, o.vel)), f0 = hz(o.midi + (o.cents ?? 0) / 100);
  let t0 = I.t0(o.midi) * r.entre(.9, 1.1), t1 = I.t1 * (.75 + .5 * v); if (art === 'abafada') { t0 *= .22; t1 *= .3; } if (art === 'morta') { t0 = .05; t1 = .02; }
  const f1 = Math.max(I.f1, f0 * 3), dur = Math.min(o.dur, t0 * 1.2), solta = art === 'morta' ? .05 : .055, n = Math.ceil((dur + solta * 2.2) * sr), out = new Float32Array(n);
  // Ataque: pulso do dedo ou da palheta, mais curto quando mais forte, com aspereza que muda a cada nota
  const w = Math.max(3, I.w * (1.35 - .6 * v) * r.entre(.85, 1.2) * sr), L = Math.ceil(w), P = sr / f0, pos = Math.max(.05, Math.min(.45, I.pos + r.g(.018) + (o.pos ?? 0))), comb = pos * P, ci = Math.floor(comb), cf = comb - ci;
  const el = L + ci + 2 + Math.ceil(.004 * sr), ex = new Float32Array(el), pul = new Float32Array(L + 1); for (let i = 0; i <= L; i++) { const e = .5 - .5 * Math.cos(TAU * (i + .5) / (L + 1)); pul[i] = e * (1 + I.ruido * (r() * 2 - 1) * 2); }
  for (let i = 0; i <= L; i++) { ex[i] += pul[i]; if (i + ci < el) ex[i + ci] -= pul[i] * (1 - cf); if (i + ci + 1 < el) ex[i + ci + 1] -= pul[i] * cf; }
  for (let i = 0; i < el; i++) ex[i] += I.unha * (r() * 2 - 1) * Math.exp(-i / (.0011 * sr)) * (.5 + v) * .5;
  const cor = I.cor * (.45 + 1.25 * v) * r.entre(.88, 1.14) * (art === 'abafada' ? .7 : 1), k = 1 - Math.exp(-TAU * Math.min(cor, sr * .4) / sr); let z = 0; const norma = 1 / Math.sqrt(w * k) * 1.9; for (let i = 0; i < el; i++) { z += k * (ex[i] - z); ex[i] = z * norma; }
  const amp = v ** 1.35 * (art === 'morta' ? .6 : 1), nRamp = o.de !== undefined ? Math.round(.085 * sr) : 0;
  for (const [cents, tm, peso] of [[-.35, 1, .62], [.45, .42, .38]]) {
    const f = f0 * 2 ** (cents / 1200), H = perda(f, t0 * tm, f1, Math.min(t1, t0 * tm), sr), c = I.rig, ap = c ? 2 * atrasoAP(c, f, sr) : 0, alvo = sr / f - H.atraso - ap;
    const cap = 1 << Math.ceil(Math.log2(sr / Math.min(f, o.de !== undefined ? hz(o.de) : f) + 16)), M = cap - 1, buf = new Float32Array(cap); let lp = 0, x1 = 0, y1 = 0, x2 = 0, y2 = 0, g = H.g;
    const ini = Math.round(dur * sr), gs = 10 ** (-3 / (f0 * solta)), tens = I.tens * v * v / 1200 * Math.LN2, kt = Math.exp(-1 / (.035 * sr)); let te = tens, D = -1, fr = 0, c0 = 0, c1 = 0, c2 = 0, c3 = 0;
    for (let i = 0; i < n; i++) {
      if ((i & 15) === 0) { // tensão do ataque e arraste mudam o comprimento do laço aos poucos
        let d = alvo * (1 - te); for (let q = 0; q < 16; q++) te *= kt; if (i < nRamp) { const u = i / nRamp, s = u * u * (3 - 2 * u); d += (sr / hz(o.de) - sr / f0) * (1 - s); }
        D = Math.floor(d) - 1; fr = d - D; const a = fr, b = fr - 1, e = fr - 2, h = fr - 3; c0 = -b * e * h / 6; c1 = a * e * h / 2; c2 = -a * b * h / 2; c3 = a * b * e / 6; if (i >= ini) g = H.g * (1 + (gs - 1) * Math.min(1, (i - ini + 16) / (.02 * sr)));
      }
      const j = i + cap * 4; let y = c0 * buf[(j - D) & M] + c1 * buf[(j - D - 1) & M] + c2 * buf[(j - D - 2) & M] + c3 * buf[(j - D - 3) & M];
      lp = (1 - H.a) * y + H.a * lp; y = lp * g; if (c) { const p = c * y + x1 - c * y1; x1 = y; y1 = p; const q = c * p + x2 - c * y2; x2 = p; y2 = q; y = q; }
      if (i < el) y += ex[i]; buf[i & M] = y; out[i] += y * peso * amp;
    }
  }
  const fim = Math.min(n, Math.round(.012 * sr)); for (let i = 0; i < fim; i++) out[n - 1 - i] *= i / fim; return out;
}

/** Soma modos que decaem (madeira, papelão, metal). modos = [Hz, T60 s, ganho] */
function modos(out, ini, lista, amp, sr, r, largura) {
  for (const [f, t, g] of lista) { const fr = f * r.entre(.985, 1.015); if (fr > sr * .45) continue; const w = TAU * fr / sr, R = 10 ** (-3 / (t * sr)), b1 = 2 * R * Math.cos(w), b2 = -R * R, n = Math.min(out.length, ini + Math.ceil(t * sr * 1.1)), L = Math.max(2, Math.round(largura * sr)); let y1 = 0, y2 = 0; const k = amp * g * r.entre(.75, 1.25) * Math.sin(w) * 2 / L;
    for (let i = ini; i < n; i++) { const q = i - ini, x = q < L ? (.5 - .5 * Math.cos(TAU * (q + .5) / L)) * k : 0, y = x + b1 * y1 + b2 * y2; y2 = y1; y1 = y; out[i] += y; } }
}
/** Caixa de fósforos: 'tum' (polegar no fundo), 'tec' (ponta do dedo na tampa), 'chic' (sacode). O recheio são palitos batendo em horas sorteadas. */
export function fosforo(tipo, v, sr, r) {
  const out = new Float32Array(Math.ceil(.16 * sr)), forte = v ** 1.25;
  if (tipo === 'tum') modos(out, 0, [[520, .035, .9], [810, .028, .8], [1290, .02, .5], [2100, .014, .25]], forte * .9, sr, r, .0011);
  if (tipo === 'tec') modos(out, 0, [[930, .022, .6], [1480, .022, .95], [2350, .018, .7], [3600, .012, .45]], forte * .85, sr, r, .00045);
  const n = Math.round((tipo === 'chic' ? 26 : 11) * r.entre(.7, 1.3)), larg = tipo === 'chic' ? .042 : .024;
  for (let i = 0; i < n; i++) { const t = tipo === 'chic' ? larg * (r() + r()) * .5 : -Math.log(1 - r()) * larg * .4 + .001, a = forte * (tipo === 'chic' ? .2 : .17) * Math.exp(-t / larg) * r.entre(.3, 1); modos(out, Math.min(out.length - 2, Math.round(t * sr)), [[r.entre(1700, 2900), .008, 1], [r.entre(3200, 6200), .006, .8]], a, sr, r, .0002); }
  return out;
}
/** Madeira: 'mao' (palma na mesa, faz as vezes do surdo) e 'no' (nó do dedo no tampo). Os modos acima de 350 Hz são o que o celular mostra. */
export function madeira(tipo, v, sr, r) {
  const out = new Float32Array(Math.ceil(.34 * sr)), f = v ** 1.2;
  if (tipo === 'mao') { modos(out, 0, [[118, .16, .3], [182, .14, .4], [288, .12, .6], [421, .10, .78], [603, .08, .72], [870, .055, .5], [1240, .032, .25]], f, sr, r, .0022); let z = 0; for (let i = 0, n = .02 * sr; i < n; i++) { z += .25 * (r() * 2 - 1 - z); out[i] += z * f * .16 * Math.sin(Math.PI * i / n); } }
  else modos(out, 0, [[392, .06, .5], [655, .055, .8], [1040, .04, .7], [1710, .026, .4], [2600, .016, .2]], f * .7, sr, r, .0009);
  return out;
}
/** Chocalho: grãos sorteados dentro de um gesto de vai ou de volta. */
export function chocalho(v, longo, sr, r) {
  const d = longo ? .085 : .055, out = new Float32Array(Math.ceil((d + .04) * sr)), n = out.length, R = [[2900, .55], [4700, 1], [7300, .7]].filter(x => x[0] < sr * .44).map(([f, g]) => { const q = .965 - f / sr * .25, w = TAU * f * r.entre(.96, 1.04) / sr; return [2 * q * Math.cos(w), -q * q, g, 0, 0]; }), dens = 5200 / sr, a = v ** 1.3 * .16; let e = 0, ea = 0;
  for (let i = 0; i < n; i++) { const u = i / (d * sr), env = u < 1 ? Math.sin(Math.PI * u ** .75) ** 1.6 : 0; if (r() < dens * env) e += (r() * 2 - 1) * a * (.4 + env); e *= .7; const x = e - ea; ea = e; let y = 0; for (const m of R) { const q = x + m[0] * m[3] + m[1] * m[4]; m[4] = m[3]; m[3] = q; y += q * m[2]; } out[i] = y * .8; }
  const fim = Math.round(.01 * sr); for (let i = 0; i < fim; i++) out[n - 1 - i] *= i / fim; return out;
}
/** Ruído do dedo correndo na corda encapada do violão. */
export function rangido(v, sr, r) { const d = r.entre(.07, .15), n = Math.ceil(d * sr), out = new Float32Array(n), f0 = r.entre(1300, 1900), up = r.entre(1.1, 1.35); let a = 0, b = 0; for (let i = 0; i < n; i++) { const u = i / n, w = TAU * f0 * (1 + (up - 1) * u) / sr, y = (r() * 2 - 1) + 2 * .975 * Math.cos(w) * a - .9506 * b; b = a; a = y; out[i] = y * v * .012 * Math.sin(Math.PI * u) ** 1.5; } return out; }

/** Banco de ressonâncias em paralelo: a caixa do instrumento. */
export class Corpo {
  constructor(modos, direto, sr) { this.d = direto; this.m = modos.filter(m => m[0] < sr * .45).map(([f, q, db]) => { const w = TAU * f / sr, al = Math.sin(w) / (2 * q), a0 = 1 + al; return { b: al / a0 * 10 ** (db / 20), a1: -2 * Math.cos(w) / a0, a2: (1 - al) / a0, x1: 0, x2: 0, y1: 0, y2: 0 }; }); }
  passa(x, y) { for (let i = 0; i < x.length; i++) y[i] += x[i] * this.d; for (const m of this.m) { let { x1, x2, y1, y2 } = m; const { b, a1, a2 } = m, n = x.length; for (let i = 0; i < n; i++) { const v = x[i] + (i & 2 ? 1e-15 : -1e-15), o = b * (v - x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = o; y[i] += o; } Object.assign(m, { x1, x2, y1, y2 }); } }
}
// Ar do violão perto de 100 Hz e tampo perto de 200 Hz são da literatura; o resto e o cavaquinho inteiro são escolha de projeto, a afinar de ouvido.
export const CAIXAS = {
  violao: { direto: .5, modos: [[101, 13, 5], [196, 17, 7], [238, 22, 2], [312, 24, 1], [394, 22, 5], [483, 25, 3], [588, 24, 4], [721, 26, 2], [905, 24, 1], [1130, 20, 2], [1460, 16, 1], [1920, 12, 0], [2650, 8, -2]] },
  cavaco: { direto: .42, modos: [[262, 14, 2], [452, 17, 6], [540, 20, 3], [718, 20, 5], [905, 22, 4], [1190, 20, 5], [1530, 18, 4], [1980, 14, 3], [2570, 11, 3], [3380, 9, 1], [4500, 8, -1]] },
};
