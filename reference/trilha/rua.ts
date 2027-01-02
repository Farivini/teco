/** O caminho do som do baile até a rua: as caixas, as fachadas, o ar e o vento, mais o murmúrio de gente e os copos. Tudo calculado. */
export type Sorteio = { (): number; g(sd?: number): number; entre(a: number, b: number): number; um<T>(l: T[]): T };
const TAU = Math.PI * 2;
/** Sorteio com semente, só da música: nunca use o da partida. */
export function sorteio(semente: number): Sorteio {
  let a = semente >>> 0; const r = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return Object.assign(r, { g: (sd = 1) => sd * Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(TAU * r()), entre: (x: number, y: number) => x + (y - x) * r(), um: <T>(l: T[]) => l[Math.floor(r() * l.length)] });
}

/** Transformada de Fourier de tamanho fixo (potência de dois), feita no próprio vetor. */
export class Fourier {
  readonly n: number; private c: Float64Array; private s: Float64Array; private troca: Uint32Array;
  constructor(n: number) {
    this.n = n; this.c = new Float64Array(n / 2); this.s = new Float64Array(n / 2); for (let i = 0; i < n / 2; i++) { this.c[i] = Math.cos(TAU * i / n); this.s[i] = -Math.sin(TAU * i / n); }
    this.troca = new Uint32Array(n); const bits = Math.log2(n); for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) if (i & 1 << b) r |= 1 << bits - 1 - b; this.troca[i] = r; }
  }
  passa(re: Float64Array, im: Float64Array, volta = false) {
    const { n, c, s, troca } = this, sinal = volta ? -1 : 1;
    for (let i = 0; i < n; i++) { const j = troca[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let tam = 2; tam <= n; tam *= 2) { const m = tam / 2, passo = n / tam; for (let k = 0; k < m; k++) { const wr = c[k * passo], wi = s[k * passo] * sinal; for (let i = k; i < n; i += tam) { const j = i + m, x = re[j] * wr - im[j] * wi, y = re[j] * wi + im[j] * wr; re[j] = re[i] - x; im[j] = im[i] - y; re[i] += x; im[i] += y; } } }
    if (volta) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
  }
}

/** Multiplica o espectro por uma resposta em decibéis. O sinal é real; `im` começa em zero. */
function forma(f: Fourier, x: Float64Array, sr: number, db: (hz: number) => number) {
  const re = new Float64Array(f.n), im = new Float64Array(f.n); re.set(x); f.passa(re, im);
  for (let i = 0; i <= f.n / 2; i++) { const g = 10 ** (db(Math.max(20, i * sr / f.n)) / 20), j = (f.n - i) % f.n; re[i] *= g; im[i] *= g; if (j !== i) { re[j] *= g; im[j] *= g; } }
  f.passa(re, im, true); return re;
}
/** Eco que morre aos poucos; os agudos morrem antes. */
function cauda(f: Fourier, sr: number, r: Sorteio, dur: number, rt: number, quebra: number, atraso: number) {
  const n = Math.round(dur * sr), ini = Math.round(atraso * sr), out = new Float64Array(n + ini);
  for (const [lo, hi] of [[80, 400], [400, 1000], [1000, 2200], [2200, 5000]]) {
    const x = new Float64Array(n); for (let i = 0; i < n; i++) x[i] = r.g(); const b = forma(f, x, sr, h => -24 * Math.log2(Math.max(1, lo / h, h / hi))), t = rt / (1 + (Math.sqrt(lo * hi) / quebra) ** 1.2);
    for (let i = 0; i < n; i++) out[i + ini] += b[i] * 10 ** (-3 * i / sr / t) * Math.min(1, i / (.004 * sr));
  }
  let e = 0; for (const v of out) e += v * v; e = Math.sqrt(e); for (let i = 0; i < out.length; i++) out[i] /= e; return out;
}
/** Esquina e ar tiram o brilho, o grave da caixa atravessa a rua, e sobra a faixa que o alto-falante do celular toca. */
const longe = (f: number) => -10 * Math.log10(1 + (115 / f) ** 4) - 10 * Math.log10(1 + (f / 1900) ** 2) - 10 * Math.log10(1 + (f / 4200) ** 4) + 3 * Math.exp(-((Math.log2(f / 650) / .8) ** 2));

/** Leva um som seco até a rua. Recebe blocos de `bloco` amostras e devolve os dois lados, sem emenda entre eles. */
export class Rua {
  readonly bloco: number; private f: Fourier; private hr: Float64Array; private hi: Float64Array; private restoL: Float64Array; private restoR: Float64Array; private t = 0; private sr: number;
  constructor(sr: number, bloco: number, r: Sorteio) {
    this.sr = sr; this.bloco = bloco; const f = this.f = new Fourier(2 ** Math.ceil(Math.log2(bloco + 2.8 * sr))), n = f.n, zero = () => new Float64Array(n), folga = Math.round(.03 * sr);
    // o paredão e o pátio em volta dele: eco curto, para a batida chegar inteira
    const sala = zero(), si = zero(), c1 = cauda(f, sr, r, .9, .55, 1800, .006), c2 = cauda(f, sr, r, 1.8, 1.1, 1500, .024); sala[folga] = .8; c1.forEach((v, i) => { sala[folga + i] += v * .24; });
    const S = forma(f, sala, sr, longe); f.passa(S, si);
    // a rua: as fachadas dos dois lados devolvem o som várias vezes
    const lado = (s: number) => { const h = zero(); h[0] = .8; for (const [ms, g] of [[19, .26], [43, .3], [71, .22], [112, .2], [168, .13], [239, .09]]) h[Math.round((ms + s * r.entre(-3, 3)) / 1000 * sr)] += g * .85 * (r() < .5 ? -1 : 1); c2.forEach((v, i) => { h[i] += v * .17; }); return h; };
    const a = lado(-1), b = lado(1), hr = this.hr = zero(), hi = this.hi = zero(); for (let i = 0; i < n; i++) { const m = (a[i] + b[i]) / 2; hr[i] = m + .5 * (a[i] - m); hi[i] = .86 * m + .5 * (b[i] - m); } // vem um pouco mais de um lado
    f.passa(hr, hi); for (let i = 0; i < n; i++) { const x = hr[i], y = hi[i]; hr[i] = x * S[i] - y * si[i]; hi[i] = x * si[i] + y * S[i]; }
    f.passa(hr, hi, true); const fim = n - bloco; for (let i = 0; i < n; i++) { const g = i < fim ? Math.min(1, (fim - i) / (.05 * sr)) : 0; hr[i] *= g; hi[i] *= g; } f.passa(hr, hi); // nada pode dar a volta no bloco
    this.restoL = new Float64Array(n - bloco); this.restoR = new Float64Array(n - bloco);
  }
  passa(seco: Float32Array): [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] {
    const { f, bloco, sr, hr, hi, restoL, restoR } = this, re = new Float64Array(f.n), im = new Float64Array(f.n), L = new Float32Array(bloco), R = new Float32Array(bloco); re.set(seco); f.passa(re, im);
    for (let i = 0; i < f.n; i++) { const x = re[i], y = im[i]; re[i] = x * hr[i] - y * hi[i]; im[i] = x * hi[i] + y * hr[i]; } f.passa(re, im, true); // parte real: esquerda; imaginária: direita
    for (let i = 0; i < restoL.length; i++) { re[i] += restoL[i]; im[i] += restoR[i]; }
    restoL.set(re.subarray(bloco)); restoR.set(im.subarray(bloco));
    // o vento leva e traz, sem ciclo que se reconheça
    const vento = (t: number) => 10 ** ((1.1 * Math.sin(TAU * t / 17.3 + .4) + .8 * Math.sin(TAU * t / 7.9 + 2) + .6 * Math.sin(TAU * t / 31.7 + 4.1) + .35 * Math.sin(TAU * t / 4.3 + 1.1)) / 20); let g = vento(this.t), passo = 0;
    for (let i = 0; i < bloco; i++) { if (i % 240 === 0) { g = vento(this.t + i / sr); passo = (vento(this.t + (i + 240) / sr) - g) / 240; } L[i] = re[i] * g; R[i] = im[i] * g; g += passo; }
    this.t += bloco / sr; return [L, R];
  }
}

const VOGAIS = [[730, 1150, 2500], [530, 1750, 2500], [320, 2200, 2900], [480, 900, 2450], [330, 800, 2300], [620, 1300, 2500]], LARGURA = [90, 120, 170], PESO = [1, .6, .3];
/** Conversa sem palavra nenhuma: sílabas soltas de nove pessoas, com frases e pausas, e um copo batendo de vez em quando. */
export class Gente {
  private pessoas: { f0: number; esc: number; perto: number; i: number; resta: number; s: number; g: number }[]; private sons: { i: number; s: Float32Array }[] = []; private pos = 0; private copo: number; private sr: number; private r: Sorteio;
  constructor(sr: number, r: Sorteio, quantos = 9) {
    this.sr = sr; this.r = r; this.copo = r.entre(3, 7) * sr;
    this.pessoas = Array.from({ length: quantos }, (_, g) => ({ f0: g % 2 ? r.entre(95, 150) : r.entre(170, 235), esc: g % 2 ? 1 : 1.14, perto: r.entre(.5, 1), i: Math.round(r.entre(0, 3) * sr), resta: Math.floor(r.entre(4, 16)), s: 0, g }));
  }
  private silaba(p: Gente['pessoas'][number], k: number) {
    const { sr, r } = this, out = new Float32Array(k), fala = p.f0 * (1 + .14 * Math.sin(p.s * .8 + p.g) - .012 * p.s) * r.entre(.97, 1.03), curva = r.entre(-.06, .06), F = r.um(VOGAIS), n = Math.floor(3300 / p.f0), a = new Float64Array(n + 1), b = new Float64Array(n + 1), vol = p.perto * r.entre(.5, 1); let fase = 0;
    for (let q = 1; q <= n; q++) { let v = 0; for (let j = 0; j < 3; j++) v += PESO[j] / (1 + ((q * p.f0 - F[j] * p.esc) / LARGURA[j]) ** 2); v /= q ** .35; a[q] = v * Math.cos(q * q); b[q] = v * Math.sin(q * q); }
    for (let i = 0; i < k; i++) { fase += TAU * fala * (1 + curva * i / k) / sr; const c = Math.cos(fase), s = Math.sin(fase); let x = c, y = s, soma = .05 * (r() + r() + r() - 1.5) * 2; for (let q = 1; q <= n; q++) { soma += y * a[q] + x * b[q]; const z = x * c - y * s; y = x * s + y * c; x = z; } out[i] = soma * Math.sin(Math.PI * (i + .5) / k) ** .7 * vol; }
    return out;
  }
  private vidro() {
    const { sr, r } = this, f = r.entre(1500, 2300), a = r.entre(.35, 1) * 1.9, out = new Float32Array(Math.round(.35 * sr));
    for (const [m, g, d] of [[1, 1, .09], [2.32, .5, .05], [4.1, .2, .025]]) if (f * m < sr * .45) for (let i = 0; i < out.length; i++) out[i] += a * g * Math.sin(TAU * f * m * i / sr) * Math.exp(-i / sr / d); return out;
  }
  bloco(n: number) {
    const { sr, r } = this, fim = this.pos + n, out = new Float32Array(n);
    for (const p of this.pessoas) while (p.i < fim) { const d = r.entre(.11, .24), k = Math.round(d * sr); if (r() > .06) this.sons.push({ i: p.i, s: this.silaba(p, k) }); p.i += Math.round(k * r.entre(.92, 1.12)); p.s++; if (--p.resta <= 0) { p.s = 0; p.resta = Math.floor(r.entre(4, 16)); p.i += Math.round(r.entre(.5, 4.5) * sr); } }
    while (this.copo < fim) { for (let b = 0, q = r.um([1, 1, 2, 3]); b < q; b++) this.sons.push({ i: Math.round(this.copo + b * r.entre(.07, .16) * sr), s: this.vidro() }); this.copo += r.entre(5, 17) * sr; }
    this.sons = this.sons.filter(({ i, s }) => { const a = Math.max(0, i - this.pos), z = Math.min(n, i + s.length - this.pos), o = this.pos - i; for (let j = a; j < z; j++) out[j] += s[j + o]; return i + s.length > fim; });
    this.pos = fim; return out;
  }
}
