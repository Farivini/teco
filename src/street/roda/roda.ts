// @ts-nocheck — portado sem mudança do protótipo aprovado (reference/trilha/prototipo/roda.mjs)
/**
 * A roda: quem toca, o quê e quando. Composição original por regras; nenhuma melodia, letra ou progressão foi copiada de obra.
 * `new Roda(semente)` devolve eventos por trechos (`proximo()`), sem fim. A semente é só da música: nunca use o sorteio da partida.
 * Evento: { t (s), q: quem, tipo, midi?, vel, dur?, art?, de?, cents? }
 */
import { sorteio } from './sintese.ts';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mod = (a, n) => ((a % n) + n) % n;
/** Balanço medido: Haugen e Godøy (2014) acharam 23 / 23,6 / 22,8 / 30,7% do tempo para as quatro semicolcheias (pandeiro). */
const BALANCO = [0, .230, .466, .694];
const MAIOR = [0, 2, 4, 5, 7, 9, 11], MENOR = [0, 2, 3, 5, 7, 8, 11];
const TIPO = { M: [0, 4, 7, 9], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], m6: [0, 3, 7, 9], 7: [0, 4, 7, 10], dim: [0, 3, 6, 9], m7b5: [0, 3, 6, 10], '7b9': [0, 4, 7, 10] };
// Harmonia funcional comum (tônica, saída, preparação, cadência). Cada frase de 8 compassos junta quatro casas de dois; '|' divide o compasso.
const CASAS = {
  maior: {
    abre: ['0M 0M', '0M 0M|9 7', '0M 7M', '0maj7 5M', '0M 1dim', '0M|7 7 0M', '4m7 9 7', '0M 0 7'],
    anda: ['2m7 7 7', '2 7 7 7', '2m7 2m7', '5M 5m6', '9 7 2m7', '2m7 7 7|7 7', '5M 6dim', '9m7 2 7'],
    volta: ['0M 0 7', '4m7 9 7', '0M 9 7', '5M 5m6', '4m7|9 7 2m7', '7m7 0 7', '0M 3dim', '11m7b5 4 7'],
    meia: ['2 7 7 7', '2m7 7 7', '6dim 7 7', '2 7|2m7 7 7', '9 7|2 7 7 7'],
    fecha: ['2m7|7 7 0M', '7 7 0M', '5m6|7 7 0M', '2 7|7 7 0M', '1dim|2m7 7 7|0M', '2m7|1 7 0M'],
  },
  menor: {
    abre: ['0m7 0m7', '0m6 7 7', '0m7 5m7', '0m7 0 7', '0m7|0m6 2m7b5', '0m7 8M', '0m6 11dim'],
    anda: ['5m7 7 7', '2m7b5 7 7', '5m7 10 7', '5m6 0m7', '8 7 7 7', '0 7 5m7'],
    volta: ['0m7 0 7', '3M 0 7', '0m7 8 7', '5m7 0m7', '3M 2m7b5', '5m7|10 7 3M'],
    meia: ['2m7b5 7 7', '8 7 7 7', '2 7 7 7', '5m6 7 7', '9m7b5 7 7'],
    fecha: ['2m7b5|7 7 0m6', '7 7 0m7', '8 7|7 7 0m6', '5m6|7 7 0m7', '5m7|2m7b5 0m6'],
  },
};
const lerCasa = (s) => { // "2m7|7 7 0M" -> compassos, cada um com 1 ou 2 acordes. "n 7" é dominante.
  return s.replace(/(?<=^|[ |])(\d+) 7(?= |\||$)/g, '$1d').split(' ').map(c => c.split('|').map(x => { const m = /^(\d+)(.*)$/.exec(x); return { g: +m[1], q: m[2] === 'd' ? '7' : m[2] || 'M' }; }));
};

export class Roda {
  t; constructor(semente = 1, op = {}) {
    this.r = sorteio(semente ^ 0x5EED); this.t = op.inicio ?? .6; this.op = op; this.n = 0; this.frasesVistas = new Set(); this.ritmosVistos = []; this.harmVista = []; this.marcas = []; this.fila = []; this.tomAnt = -1; this.ult = { violao: 69, cavaco: 76 };
    // Cada pessoa tem mania própria: adiantada, atrasada, mais ou menos firme
    this.gente = { cavaco: { of: -.005, sd: .0055, b: 1.0 }, violao: { of: .004, sd: .0065, b: .82 }, fosforo: { of: 0, sd: .0045, b: 1 }, madeira: { of: .003, sd: .006, b: .85 }, chocalho: { of: -.002, sd: .006, b: 1.05 } };
    for (const g of Object.values(this.gente)) { g.d = 0; g.e = 1; }
  }
  marca(nome, extra) { this.marcas.push({ t: this.t, nome, ...extra }); }
  /** Instante de uma posição em semicolcheias desde o começo da frase, com balanço, mania, deriva e tremor de cada um. */
  quando(q, p16) { const g = this.gente[q], tempo = Math.floor(p16 / 4), s = p16 - tempo * 4, i = Math.floor(s), f = s - i, B = (k) => k > 3 ? 1 : BALANCO[k] * g.b + k / 4 * (1 - g.b), u = tempo + B(i) + (B(i + 1) - B(i)) * f;
    const a = clamp(Math.floor(u / 2), 0, this.comp.length - 2); return this.comp[a] + (this.comp[a + 1] - this.comp[a]) * (u / 2 - a) + g.of + g.d + this.r.g(g.sd); }
  toca(q, tipo, p16, vel, o = {}) { const g = this.gente[q]; vel = clamp(vel * g.e * (1 + this.r.g(.09)), .04, 1); const e = { t: Math.max(0, this.quando(q, p16)), q, tipo, vel, ...o }; this.ev.push(e); return e; }
  dur16(n) { return n * this.semi; }

  // ---------- frase: relógio comum de n compassos, com respiração de andamento ----------
  abre(n, op = {}) { const r = this.r; this.ev = []; this.comp = [this.t]; this.nc = n; for (let i = 0; i < n + 2; i++) { this.bpm = clamp(this.bpm + r.g(.35) + (this.bpmAlvo - this.bpm) * .12, this.bpmAlvo - 3.5, this.bpmAlvo + 3.5); const freio = op.freio && i >= n - 2 ? 1 + .13 * (i - n + 3) : 1; this.comp.push(this.comp[i] + 120 / this.bpm * freio); }
    this.semi = 15 / this.bpm; for (const g of Object.values(this.gente)) { g.d = clamp(g.d * .7 + r.g(.0025), -.008, .008); g.e = clamp(1 + (g.e - 1) * .6 + r.g(.05), .8, 1.2); } }
  fecha() { this.t = this.comp[this.nc]; const ev = this.ev.sort((a, b) => a.t - b.t); return ev; }

  // ---------- harmonia ----------
  harmonia(final) {
    const C = CASAS[this.modo], r = this.r; for (let k = 0; k < 40; k++) { const s = [r.um(C.abre), r.um(C.anda), r.um(C.volta), r.um(final ? C.fecha : r() < .5 ? C.meia : C.fecha)], id = s.join('/'); if (this.harmVista.includes(id) && k < 39) continue; this.harmVista.push(id); if (this.harmVista.length > 40) this.harmVista.shift();
      const comp = s.flatMap(lerCasa); if (comp.length !== 8) throw new Error('casa torta: ' + id); return comp.map(c => c.map(a => ({ raiz: mod(this.tom + a.g, 12), q: a.q, notas: TIPO[a.q].map(x => mod(this.tom + a.g + x, 12)) }))); }
  }
  acorde(p16) { const c = this.harm[clamp(Math.floor(p16 / 8), 0, this.harm.length - 1)]; return c.length > 1 && mod(p16, 8) >= 4 ? c[1] : c[0]; }
  escala(ac) { const e = new Set((this.modo === 'maior' ? MAIOR : MENOR).map(x => mod(this.tom + x, 12))); for (const n of ac.notas) { for (const d of [1, 11]) if (!ac.notas.includes(mod(n + d, 12)) && [...e].filter(x => mod(x - n, 12) === 1 || mod(n - x, 12) === 1).length > 1) e.delete(mod(n + d, 12)); e.add(n); } return e; }

  // ---------- violão: baixo no polegar, acorde nos dedos, resposta na prima ----------
  voz(ac) { // três notas entre sol2 e si3, andando o mínimo
    const r = this.r, ant = this.vozAnt ?? [55, 60, 64], essenc = [ac.notas[1], ac.notas[3], r() < .6 ? ac.notas[2] : ac.notas[0]]; let melhor, custo = 1e9;
    for (const ordem of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) for (let base = 52; base < 61; base++) { if (mod(base, 12) !== essenc[ordem[0]]) continue; let a = base; const v = [a]; for (let i = 1; i < 3; i++) { do a++; while (mod(a, 12) !== essenc[ordem[i]] || a - v[i - 1] < 3); v.push(a); } if (v[2] > 69) continue; const c = v.reduce((s, x, i) => s + Math.abs(x - ant[i]), 0) + r() * 2; if (c < custo) { custo = c; melhor = v; } } return this.vozAnt = melhor ?? ant; }
  baixo(pc, perto = 43) { let m = perto - 6 + mod(pc - (perto - 6), 12); if (m > 50) m -= 12; if (m < 38) m += 12; return m; }
  violaoLevada(ini, n, forca = 1, solo = false) {
    const r = this.r, FAM = [[3, 6], [0, 3, 6], [2, 5], [2, 3, 6], [1, 3, 6], [3, 5, 7], [2, 5, 7], [0, 3, 5]]; if (!this.famV || r() < .5) this.famV = [r.um(FAM), r.um(FAM)];
    for (let c = 0; c < n; c++) {
      const b = (ini + c) * 8, a0 = this.acorde(b), a1 = this.acorde(b + 4), prox = this.acorde(b + 8), corrida = (ini + c) % 4 === 3 && r() < .62 || r() < .06; let fam = this.famV[c % 2]; if (r() < .22) fam = r.um(FAM);
      const bx = this.baixo(a0.raiz, this.ultB ?? 43), bx2 = a1 !== a0 ? this.baixo(a1.raiz, bx) : this.baixo(r() < .75 ? a0.notas[2] : a0.notas[1], bx - 2);
      if (r() < .93) this.toca('violao', 'corda', b, .42 * forca, { midi: bx, dur: this.dur16(r.entre(2.4, 3.6)), art: r() < .5 ? 'abafada' : 'solta' });
      if (!corrida) { this.toca('violao', 'corda', b + 4, .62 * forca, { midi: bx2, dur: this.dur16(r.entre(2.2, 3.8)), art: r() < .25 ? 'abafada' : 'solta', de: r() < .07 ? bx2 - 1 : undefined }); if (r() < .2) this.toca('violao', 'corda', b + 7, .34 * forca, { midi: bx2, dur: this.dur16(.8), art: 'abafada' }); this.ultB = bx2; }
      else this.baixaria(b + r.um([2, 3, 4]), b + 8, bx, this.baixo(prox.raiz, bx), forca);
      for (const p of fam) { if (corrida && p > 2 && r() < .75) continue; if (r() < .08) continue; const ac = p === 7 ? prox : p >= 4 ? a1 : a0, v = this.voz(ac), curto = r() < .62, ve = (p === 3 || p === 6 ? .46 : .36) * forca * (.85 + .3 * r()), esp = r.entre(.0015, .007), t0 = this.toca('violao', 'corda', b + p, ve, { midi: v[0], dur: this.dur16(curto ? r.entre(.7, 1.1) : r.entre(1.6, 2.6)), art: curto && r() < .5 ? 'abafada' : 'solta' });
        for (let i = 1; i < 3; i++) this.ev.push({ ...t0, t: t0.t + esp * i, midi: v[i], vel: clamp(t0.vel * r.entre(.85, 1.12), .04, 1) }); }
      if (r() < .16) this.toca('violao', 'corda', b + r.um([1, 5, 7]), .2, { midi: 50 + Math.floor(r() * 8), dur: .05, art: 'morta' });
      if (r() < .05) this.toca('violao', 'rangido', b + 3.6, r.entre(.4, 1));
    }
  }
  baixaria(p0, p1, de, para, forca) { // corrida de baixo que chega de vizinho no próximo acorde
    const r = this.r, passo = r() < .7 ? 1 : 2, n = Math.floor((p1 - p0) / passo); let m = de + r.um([0, 3, 4, 7, 12, -3]); if (m > 57) m -= 12; const notas = [], sobe = para > m ? 1 : -1;
    for (let i = n; i > 0; i--) { const p = p1 - i * passo, e = this.escala(this.acorde(p)); if (i === 1) m = para + (r() < .6 ? -1 : r() < .5 ? 1 : 2); else { const falta = para - m; let d = Math.abs(falta) > i * 2 ? Math.sign(falta) * 2 : r() < .72 ? sobe : -sobe; let k = m + d, g = 0; while (!e.has(mod(k, 12)) && g++ < 4) k += Math.sign(d); m = clamp(k, 38, 60); } notas.push([p, m]); }
    notas.forEach(([p, x], i) => this.toca('violao', 'corda', p, (.44 + .2 * i / n) * forca, { midi: x, dur: this.dur16(passo * r.entre(.8, 1.15)), art: r() < .2 ? 'abafada' : 'solta' })); this.ultB = para;
  }

  // ---------- cavaquinho ----------
  posicao(ac) { // casa em cada corda (ré sol si ré), mão pequena, perto da última
    const r = this.r, solta = [62, 67, 71, 74], ant = this.posAnt ?? 4; let melhor, custo = 1e9; for (let p = 0; p < 9; p++) { const v = [], cs = []; let c = Math.abs(p - ant) * .5 + r() * 1.2 + (p > 6 ? 1.5 : 0); for (let i = 0; i < 4; i++) { let ok = -1; for (let f = p; f < p + 4; f++) if (ac.notas.includes(mod(solta[i] + f, 12)) && (ok < 0 || r() < .4)) ok = f; if (ok < 0) { c += 5; continue; } v.push(solta[i] + ok); cs.push(mod(solta[i] + ok, 12)); } if (!cs.includes(ac.notas[1])) c += 3; if (ac.q !== 'M' && !cs.includes(ac.notas[3])) c += 3; c += (4 - new Set(cs).size) * .7; if (c < custo) { custo = c; melhor = v; this.posN = p; } } this.posAnt = this.posN; return melhor; }
  palhetada(p, v, vel, dur, baixo, art) { const r = this.r, seq = baixo ? v : [...v].reverse(), esp = r.entre(.0025, .0065) * (1.3 - vel * .6), e0 = this.toca('cavaco', 'corda', p, vel, { midi: seq[0], dur, art }); for (let i = 1; i < seq.length; i++) if (r() < .95) this.ev.push({ ...e0, t: e0.t + esp * i, midi: seq[i], vel: clamp(e0.vel * r.entre(.8, 1.1), .04, 1) }); }
  cavacoCentro(ini, n, forca = 1) {
    const r = this.r, FAM = [[0, 2, 3, 5, 7], [0, 3, 4, 6], [2, 3, 5, 6], [1, 2, 4, 6, 7], [0, 1, 3, 6], [2, 5, 6], [0, 3, 6, 7], [1, 3, 4, 6]]; if (!this.famC || r() < .5) this.famC = [r.um(FAM), r.um(FAM)];
    for (let c = 0; c < n; c++) { const b = (ini + c) * 8; let fam = this.famC[c % 2]; if (r() < .25) fam = r.um(FAM); let ac, v; for (let p = 0; p < 8; p++) { const a = p === 7 ? this.acorde(b + 8) : this.acorde(b + p); if (a !== ac) { ac = a; v = this.posicao(a); } const desce = p % 2 === 0; if (fam.includes(p)) { if (r() < .06) continue; const curto = r() < .68; this.palhetada(b + p, v, (p % 4 === 3 ? .44 : p % 4 === 0 ? .3 : .36) * forca, this.dur16(curto ? r.entre(.45, .8) : r.entre(1.1, 1.9)), desce, curto && r() < .35 ? 'abafada' : 'solta'); } else if (r() < .3) this.palhetada(b + p, r.um([v.slice(0, 2), v.slice(1)]), .17 * forca, .05, desce, 'morta'); } }
  }

  // ---------- melodia: motivo, resposta, chegada ----------
  ritmo(tam) { // posições em semicolcheias dentro de `tam`
    const r = this.r, PES = [.5, .42, .6, .74, .5, .55, .72, .7]; for (let k = 0; k < 60; k++) { const ini = r.um([0, 1, 1, 2, 3, 3]), den = r.entre(.75, 1.25), fim = tam - r.um([2, 3, 4, 5]), o = []; let seg = 0; for (let p = ini; p <= fim; p++) { if (r() < PES[p % 8] * den) { if (++seg > 5) { seg = 0; continue; } o.push(p); } else seg = 0; } if (o.length < Math.max(4, tam * .3)) continue; const id = o.map(x => x - o[0]).join(','); if (this.ritmosVistos.slice(-60).includes(id)) continue; this.ritmosVistos.push(id); return o; } return [0, 3, 6, 8, 11]; }
  melodia(q, ini16, tam, op = {}) {
    const r = this.r, [lo, hi] = q === 'cavaco' ? [66, 86] : [60, 77], pos = op.ritmo ?? this.ritmo(tam); let notas, sig;
    for (let k = 0; k < 30; k++) {
      let m = clamp(this.ult[q] + Math.round(r.g(3)), lo + 3, hi - 3), dir = r() < .5 ? 1 : -1; notas = []; const alvoFim = r.um([0, 1, 2]);
      pos.forEach((p, i) => { const P = ini16 + p, ac = this.acorde(P), e = this.escala(ac), ult = i === pos.length - 1, longa = (pos[i + 1] ?? 99) - p > 2, forte = p % 4 === 0 || longa || ult; if (r() < .3 || m > hi - 3 && dir > 0 || m < lo + 3 && dir < 0) dir = -dir; if (m > hi - 3) dir = -1; if (m < lo + 3) dir = 1;
        const salto = r.peso([0, 1, 2, 4, 7], [i ? .10 : .5, .46, .2, .18, .06]); let x = m; if (salto) { x = m + dir * salto; }
        const ok = (y) => forte || salto >= 4 ? ac.notas.includes(mod(y, 12)) : e.has(mod(y, 12)); let g = 0; while (!ok(x) && g < 7) { g++; x += (g % 2 ? 1 : -1) * g * dir; } x = clamp(x, lo, hi); if (ult && op.fecha) { const alvo = ac.notas[alvoFim]; let best = x, d = 99; for (let y = lo; y <= hi; y++) if (mod(y, 12) === alvo && Math.abs(y - x) < d) { d = Math.abs(y - x); best = y; } x = best; } notas.push(x); m = x; });
      for (let i = 0; i < notas.length - 1; i++) { const f = pos[i + 1] % 4 === 0 || i + 1 === notas.length - 1; if (f && pos[i + 1] - pos[i] === 1 && r() < .24) notas[i] = notas[i + 1] - 1; } // vizinha cromática por baixo, jeito de choro
      const iv = notas.slice(1).map((x, i) => (x - notas[i]) + ':' + (pos[i + 1] - pos[i])); sig = []; for (let i = 0; i + 5 <= iv.length; i++) sig.push(iv.slice(i, i + 5).join(' ')); if (iv.filter(x => x.startsWith('0:')).length > iv.length * .35) continue; if (!sig.some(s => this.frasesVistas.has(s))) break;
    }
    sig.forEach(s => this.frasesVistas.add(s)); this.ult[q] = notas[notas.length - 1]; const F = op.forca ?? 1;
    pos.forEach((p, i) => { const sus = Math.min((pos[i + 1] ?? p + 5) - p, 6), arco = .82 + .3 * Math.sin(Math.PI * (i + .5) / pos.length), ac = p % 4 === 3 || p % 4 === 0 && r() < .4 ? 1.12 : .94, vel = (q === 'cavaco' ? .56 : .6) * arco * ac * F, erro = r() < .012; if (erro) { this.toca(q, 'corda', ini16 + p - .3, vel * .7, { midi: notas[i] + 1, dur: this.dur16(.35) }); }
      const o = { midi: notas[i], dur: this.dur16(sus * r.entre(.78, 1.05)), art: r() < .05 ? 'morta' : r() < .1 && sus < 2 ? 'abafada' : 'solta' }; if (r() < .09 && sus > 1) o.de = notas[i] - r.um([1, 1, 2]); this.toca(q, 'corda', ini16 + p, vel, o);
      if (q === 'cavaco' && sus >= 5 && r() < .12) for (let k = 1; k < sus - 1; k += .5) this.toca(q, 'corda', ini16 + p + k, vel * r.entre(.35, .5), { midi: notas[i], dur: this.dur16(.55) }); // tremolo curto de palheta
      if (q === 'violao' && r() < .12) this.toca(q, 'corda', ini16 + p, vel * .7, { midi: notas[i] - r.um([3, 4, 8, 9]), dur: this.dur16(sus * .8) }); });
    return pos;
  }

  // ---------- percussão ----------
  bateFosforo(ini, n, forca = 1) { // ciclo de 16 (7+9) do tamborim, que é de todo mundo; quem bate troca de lado, tira e põe
    const r = this.r; if (this.ciclo === undefined || r() < .12) { this.ciclo = r() < .5 ? 0 : 8; this.tira = Math.floor(r() * 9); } const BASE = [0, 2, 4, 5, 7, 9, 11, 12, 14], sinc = r() < .5;
    for (let p = ini * 8; p < (ini + n) * 8; p++) { const k = mod(p + this.ciclo + (sinc ? 1 : 0), 16), i = BASE.indexOf(k), fim = p >= (ini + n) * 8 - 6 && (ini + n) % 8 === 0; if (fim && r() < .4) { this.toca('fosforo', 'tec', p, .5 * forca * r.entre(.7, 1.2)); continue; } if (i >= 0 && i !== this.tira && r() > .07) this.toca('fosforo', p % 8 === 4 || p % 8 === 0 && r() < .4 ? 'tum' : 'tec', p, (p % 4 === 3 ? .66 : p % 4 === 0 ? .56 : .5) * forca); else if (r() < .72) this.toca('fosforo', 'chic', p, (p % 4 === 3 ? .42 : .27) * forca); }
  }
  bateMadeira(ini, n, forca = 1) { const r = this.r; for (let c = 0; c < n; c++) { const b = (ini + c) * 8; if (r() < .8) this.toca('madeira', 'mao', b, .36 * forca); if (r() < .95) this.toca('madeira', 'mao', b + 4, .68 * forca); if (r() < .22) this.toca('madeira', 'mao', b + r.um([6, 7]), .34 * forca); if (r() < .3) this.toca('madeira', 'no', b + r.um([3, 6, 7]), .34 * forca); if ((ini + c) % 8 === 7 && r() < .6) for (const p of r.um([[5, 6, 7], [3, 5, 7], [2, 3, 5, 6]])) this.toca('madeira', 'no', b + p, r.entre(.35, .6) * forca); } }
  bateChocalho(ini, n, forca = 1) { const r = this.r, AC = [.86, .4, .5, .8]; for (let p = ini * 8; p < (ini + n) * 8; p++) if (r() > .035) this.toca('chocalho', 'chocalho', p, AC[p % 4] * .8 * forca * (.88 + .12 * Math.sin(p / 16 * Math.PI)), { longo: p % 2 === 0 }); }

  // ---------- a conversa da roda ----------
  silencio(s, nome, cor = 0) { this.marca(nome, { dur: s }); const ev = [], r = this.r, t0 = this.t; this.t += s; if (cor && s > 5) { if (r() < (nome === 'parada' ? .25 : .4)) ev.push(...this.afina(t0 + r.entre(1.5, s - 4))); else if (r() < .5) { let t = t0 + r.entre(1.5, s - 2); for (let i = 0, n = r.um([2, 3, 4]); i < n; i++) { ev.push({ t, q: 'fosforo', tipo: r.um(['tec', 'tum', 'chic']), vel: r.entre(.2, .42) }); t += r.entre(.12, .4); } } } return ev; }
  afina(t) { // alguém confere a corda: bate duas, torce a tarraxa, confere de novo
    const r = this.r, cav = r() < .5, q = cav ? 'cavaco' : 'violao', [a, b] = cav ? r.um([[67, 71], [71, 74], [62, 67]]) : r.um([[45, 50], [50, 55], [59, 64]]), ev = []; let c = -r.entre(18, 38); this.marca('afina'); for (let i = 0; i < 3; i++) { ev.push({ t, q, tipo: 'corda', midi: a, vel: r.entre(.28, .4), dur: .9 }, { t: t + r.entre(.05, .3), q, tipo: 'corda', midi: b, vel: r.entre(.28, .4), dur: .8, cents: c }); c = i ? r.g(2) : c * .35; t += r.entre(.65, 1.05); } return ev; }
  comeca() { // nova música: tom, modo, andamento, gente
    const r = this.r; let tom; do tom = r.um([7, 2, 0, 5, 9, 4, 10]); while (tom === this.tomAnt); this.tomAnt = this.tom = tom; this.modo = r() < .62 ? 'maior' : 'menor'; this.bpmAlvo = this.bpm = r.entre(80, 97); this.nivel = { chocalho: 0, madeira: 0, fosforo: 0, cavaco: 0, violao: 0 }; this.plano = this.roteiro(); this.vozAnt = this.posAnt = this.famV = this.famC = this.ciclo = undefined; this.n++; this.marca('musica', { n: this.n, tom, modo: this.modo, bpm: +this.bpm.toFixed(1) }); }
  roteiro() { const r = this.r, meio = ['conversa', 'levada', 'conversa', 'cavaco', 'violao', 'seco', 'conversa', 'levada', 'batucada'], p = [r.um(['entra-caixa', 'entra-violao', 'entra-cavaco', 'entra-violao'])]; let ant = ''; const n = 4 + Math.floor(r() * 4), para = r() < .75 ? 2 + Math.floor(r() * (n - 2)) : -1; for (let i = 0; i < n; i++) { let x; do x = r.um(meio); while (x === ant && r() > .22); if (i === para) p.push('para', r.um(['volta-violao', 'volta-caixa', 'volta-cavaco'])); p.push(x); ant = x; } p.push(r.um(['acaba', 'acaba', 'acaba-aos-poucos', 'desanda'])); return p; }
  /** Próximo trecho de eventos. Chame quando a fila estiver acabando. */
  proximo() {
    const r = this.r; if (!this.plano?.length) { const seg = this.n ? r.entre(7, 16) : 0, ev = seg ? this.silencio(seg, 'intervalo', 1) : []; this.comeca(); if (this.op.roteiro && this.n === 1) this.plano = [...this.op.roteiro]; return ev; }
    const s = this.plano.shift(), prox = this.plano[0]; if (s === 'para') return this.silencio(this.op.parada ?? r.entre(4, 9), 'parada', this.op.parada ? 0 : 1);
    this.marca(s); const vaiParar = prox === 'para', final = s.startsWith('acaba') || vaiParar, curto = /^(entra|volta|desanda|batucada|seco)/.test(s), n = curto ? 4 : 8; this.abre(n, { freio: s === 'acaba' }); this.harm = this.harmonia(final); if (n === 4) this.harm = final ? this.harm.slice(4) : this.harm.slice(0, 4);
    const F = s.startsWith('entra') || s.startsWith('volta') ? .82 : r.entre(.9, 1.08), choc = this.chocLiga = r() < .3 ? !this.chocLiga : !!this.chocLiga, fim = final ? n - 1 : n; let cheio = true;
    if (s.endsWith('-caixa')) { this.bateFosforo(r() < .4 ? 1 : 0, n - (r() < .4 ? 1 : 0) - 1 + 1, .85); if (r() < .7) this.bateMadeira(2, 2, .7); this.violaoLevada(2, 2, .75); cheio = false; }
    else if (s.endsWith('-violao')) { this.violaoLevada(0, n, .9, true); this.bateFosforo(2, 2, .7); if (r() < .4) this.melodia('cavaco', 24 + r.um([1, 2, 3]), 8, { forca: .8 }); cheio = false; }
    else if (s.endsWith('-cavaco')) { this.melodia('cavaco', 0, 15, { forca: .92 }); this.violaoLevada(1, n - 1, .7); this.bateFosforo(2, 2, .75); if (r() < .5) this.cavacoCentro(2, 2, .8); cheio = false; }
    else if (s === 'conversa') { // violão pergunta, cavaquinho responde (ou o contrário)
      const quem = r() < .62 ? ['violao', 'cavaco'] : ['cavaco', 'violao'], f = fim; for (let c = 0; c < 8; c += 4) { const rit = this.melodia(quem[0], c * 8, 16, { fecha: r() < .5, forca: F }), resp = r() < .5 ? rit.map(x => x + (r() < .12 ? 1 : 0)).filter((x, i, a) => !i || x > a[i - 1]) : undefined; if (c + 2 < f) this.melodia(quem[1], c * 8 + 16, c + 4 > f ? 9 : 15, { ritmo: c + 4 > f ? undefined : resp, fecha: true, forca: F });
        const [v, k] = quem[0] === 'violao' ? [[c + 2, 2], [c, 2]] : [[c, 2], [c + 2, 2]]; this.violaoLevada(v[0], Math.min(v[1], f - v[0]), .82 * F); if (r() < .75) this.cavacoCentro(k[0], Math.min(k[1], f - k[0]), .66 * F); for (const b of [k[0], k[0] + 1]) if (b < f && quem[0] === 'violao') this.toca('violao', 'corda', b * 8 + 4, .4, { midi: this.baixo(this.acorde(b * 8 + 4).raiz), dur: this.dur16(3) }); }
    }
    else if (s === 'levada') { this.violaoLevada(0, fim, F); this.cavacoCentro(0, fim, .92 * F); if (r() < .5) { this.melodia('violao', 48 + 1, 13, { fecha: true, forca: .75 }); } }
    else if (s === 'cavaco') { let c = 0; while (c < fim) { const t = Math.min(r.um([2, 2, 4]), fim - c); if (t > 0) this.melodia('cavaco', c * 8, t * 8 - (t === 1 ? 0 : 1), { fecha: c + t >= fim || r() < .4, forca: F * (.9 + .15 * (c / 8)) }); c += t; } this.violaoLevada(0, fim, .84 * F); }
    else if (s === 'violao') { let c = 0; while (c < fim) { const t = Math.min(r.um([2, 4]), fim - c); this.melodia('violao', c * 8, t * 8 - (t === 1 ? 0 : 2), { fecha: r() < .5 || c + t >= fim, forca: F }); for (let i = 0; i < t; i++) if (r() < .85) this.toca('violao', 'corda', (c + i) * 8 + (r() < .3 ? 0 : 4), .42, { midi: this.baixo(this.acorde((c + i) * 8 + 4).raiz), dur: this.dur16(3.4), art: r() < .3 ? 'abafada' : 'solta' }); c += t; } if (r() < .45) this.cavacoCentro(4, fim - 4, .55); }
    else if (s === 'seco') { if (r() < .5) this.violaoLevada(0, fim, .95); else this.cavacoCentro(0, fim, .85); if (fim > 3) this.baixaria(24 + 1, 31, 43, this.baixo(this.acorde(24).raiz), .8); }
    else if (s === 'batucada') { this.bateMadeira(0, n, 1); if (r() < .5) this.bateChocalho(0, n, 1); }
    else if (s === 'acaba' || s === 'acaba-aos-poucos') { this.violaoLevada(0, n - 2, s === 'acaba' ? F : .75); this.melodia('cavaco', 0, 15, { forca: .9 }); if (s === 'acaba') this.cavacoCentro(2, n - 4, .8); this.melodia('cavaco', (n - 4) * 8, 15, { fecha: true, forca: .85 }); this.baixaria((n - 2) * 8 + 2, (n - 1) * 8, 45, this.baixo(this.tom), .95); this.acordeFinal((n - 1) * 8, s === 'acaba' ? .8 : .45); }
    else if (s === 'desanda') { this.violaoLevada(0, 3, .8); this.cavacoCentro(0, 2, .75); this.bateFosforo(0, 2, .7); this.toca('violao', 'corda', 24, .4, { midi: 40 + r.um([0, 1, 3]), dur: .3 }); this.toca('violao', 'corda', 25.6, .3, { midi: 52, dur: .05, art: 'morta' }); this.toca('fosforo', 'chic', 26.5, .35); this.toca('madeira', 'no', 28.2, .3); this.toca('madeira', 'no', 29.1, .22); cheio = false; }
    if (cheio) { const perc = s === 'violao' ? .72 : .92; if (s !== 'acaba-aos-poucos') this.bateFosforo(0, final ? n - 1 : n, perc); else this.bateFosforo(0, 4, .7); if (s !== 'seco' && s !== 'batucada' && s !== 'acaba-aos-poucos' && r() < .8) this.bateMadeira(0, final ? n - 1 : n, perc); if (choc && !['seco', 'violao', 'batucada'].includes(s)) this.bateChocalho(r() < .3 ? 4 : 0, r() < .3 ? 0 : (final ? n - 1 : n) - 4 * +(r() < .2), .85); }
    if (vaiParar) this.acordeFinal((n - 1) * 8, .72, true); return this.fecha();
  }
  acordeFinal(p, v, seco) { const ac = { raiz: this.tom, q: this.modo === 'maior' ? 'M' : 'm6', notas: TIPO[this.modo === 'maior' ? 'M' : 'm6'].map(x => mod(this.tom + x, 12)) }, d = seco ? .32 : 1.9; this.toca('violao', 'corda', p, .75 * v, { midi: this.baixo(ac.raiz), dur: d }); this.voz(ac).forEach((m, i) => this.toca('violao', 'corda', p + .06 * i + .04, .6 * v, { midi: m, dur: d })); if (this.r() < .8) this.palhetada(p + .05, this.posicao(ac), .5 * v, seco ? .22 : 1.1, true, 'solta'); this.toca('madeira', 'mao', p, .7 * v); this.toca('fosforo', 'tum', p, .6 * v); }
}
