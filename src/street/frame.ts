import { CARD } from './art.ts';
import { ATTRIBUTES, note, type Shooter } from './shooters.ts';

/**
 * Moldura da cartinha: desenho próprio do Teco. O recorte é o da bandeirinha de festa junina, com varal no alto da janela; a nota
 * vem numa tampinha de garrafa; o papel é creme, de figurinha impressa. A janela é um furo: a pintura (art.ts) aparece por trás.
 */
const NS = 'http://www.w3.org/2000/svg', { w: W, h: H, win } = CARD;
type Attrs = Record<string, string | number>;
function s(tag: string, attrs: Attrs = {}, ...inside: (SVGElement | string)[]) { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, String(attrs[k])); e.append(...inside); return e; }
/** Mistura de duas cores #rrggbb. */
const mix = (a: string, b: string, t: number) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
const OUT = `M18 2H${W - 18}Q${W - 2} 2 ${W - 2} 18V${H - 3}L${W / 2} ${H - 32}L2 ${H - 3}V18Q2 2 18 2Z`;
const HOLE = `M${win.x + 1} ${win.y + 1}V${win.y + win.h - 1}H${win.x + win.w - 1}V${win.y + 1}Z`;
/** O mesmo recorte para o brilho que passa por cima. */
export const CUT = `polygon(4% .5%,96% .5%,99.3% 2.5%,99.3% 99.3%,50% ${(100 * (H - 32) / H).toFixed(1)}%,.7% 99.3%,.7% 2.5%)`;
const cap = (x: number, y: number, r: number) => { const teeth = 21, at: string[] = []; for (let i = 0; i < teeth * 6; i++) { const a = i / (teeth * 6) * 2 * Math.PI, d = r * (1 + .055 * Math.cos(a * teeth)); at.push(`${(x + d * Math.cos(a)).toFixed(1)} ${(y + d * Math.sin(a)).toFixed(1)}`); } return `M${at.join('L')}Z`; };
let serial = 0;
const gradient = (id: string, a: string, b: string, c = b) => s('linearGradient', { id, x1: 0, y1: 0, x2: .35, y2: 1 }, s('stop', { offset: 0, 'stop-color': a }), s('stop', { offset: .5, 'stop-color': b }), s('stop', { offset: 1, 'stop-color': c }));

/** `locked`: suprema que o nick ainda não liberou, sem número nenhum. */
export function frame(card: Shooter, ink: string, locked = false) {
  const shooter = card.wins ? null : card, open = locked ? null : card, id = `teco-f${serial++}`, dark = shooter ? mix(ink, '#1a0e06', .72) : '#050a22', paper = shooter ? '#f8edd4' : '#0a1334', text = shooter ? '#2a1a0d' : '#a9c6ff', bar = shooter ? mix(ink, '#3a1c08', .30) : '#2b4aa8';
  const rim = shooter ? [mix(ink, '#ffffff', .45), ink, mix(ink, '#2a1206', .42)] : ['#8fe4ff', '#2a6bff', '#0a1f7a'];
  const total = open ? String(note(open)) : '??', svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': open ? `${card.name}, nota ${total}. ${ATTRIBUTES.map(a => `${a.name} ${open.card[a.id]}`).join(', ')}.` : `${card.name}, bloqueada. Libera com ${card.wins} vitórias.` });
  svg.append(s('defs', {}, gradient(`${id}a`, rim[0], rim[1], rim[2]), gradient(`${id}b`, shooter ? '#ffffff' : '#dff6ff', shooter ? '#cfc6b8' : '#5f9cff', shooter ? '#877c70' : '#1b3aa8')));
  svg.append(s('path', { d: OUT + HOLE, 'fill-rule': 'evenodd', fill: `url(#${id}a)` }));
  // Letreiro pintado à mão, com a sombra do pincel de lado
  svg.append(s('path', { d: `M14 14H${W - 14}V${win.y - 5}H14Z`, fill: dark }), s('path', { d: `M19 ${win.y - 10}H${W - 19}M19 19H${W - 19}`, stroke: ink, 'stroke-width': 1.4, opacity: .75 }));
  const big = card.name.length > 11 ? 29 : 34, letter = { x: W / 2, y: 46, 'text-anchor': 'middle', 'font-size': big, 'font-weight': 900, 'font-style': 'italic' };
  svg.append(s('text', { ...letter, x: W / 2 + 2.2, y: 48.2, fill: mix(ink, '#1a0e06', .30) }, card.name), s('text', { ...letter, fill: shooter ? '#fff6e2' : '#e6f7ff' }, card.name));
  // Varal de bandeirinhas na beira da janela
  const flags = shooter ? [ink, '#fff3d6', '#f2b632', '#fff3d6'] : ['#1d55e6', '#0c1d5c', '#6fd2ff', '#0c1d5c'], n = 11, line = (t: number) => win.y - 1 + 13 * 4 * t * (1 - t);
  svg.append(s('path', { d: `M${win.x} ${win.y - 1}Q${W / 2} ${win.y + 25} ${win.x + win.w} ${win.y - 1}`, fill: 'none', stroke: shooter ? '#fff3d6' : '#4f8dff', 'stroke-width': 1.3 }));
  for (let i = 0; i < n; i++) { const t = (i + .5) / n, x = win.x + win.w * t, y = line(t), tilt = (.5 - t) * 13; svg.append(s('path', { d: 'M-8.5 0H8.5V19L0 13L-8.5 19Z', fill: flags[i % 4], transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${tilt.toFixed(1)})`, stroke: dark, 'stroke-width': .8, 'stroke-opacity': .5 })); }
  svg.append(s('path', { d: HOLE, fill: 'none', stroke: dark, 'stroke-width': 3 }));
  // Papel com os números
  const top = win.y + win.h + 8; svg.append(s('path', { d: `M14 ${top}H${W - 14}V${H - 22}L${W / 2} ${H - 47}L14 ${H - 22}Z`, fill: paper }), s('path', { d: `M19 ${top + 5}H${W - 19}V${H - 31}L${W / 2} ${H - 54}L19 ${H - 31}Z`, fill: 'none', stroke: bar, 'stroke-width': 1.2, opacity: .55 }));
  ATTRIBUTES.forEach((a, i) => {
    const y = top + 29 + i * 26, v = open?.card[a.id], x = 118, long = 116;
    svg.append(s('text', { x: 28, y, 'font-size': 20, 'font-weight': 800, fill: text }, a.name), s('rect', { x, y: y - 12, width: long, height: 10, rx: 5, fill: bar, opacity: .24 }));
    if (v !== undefined) svg.append(s('rect', { x, y: y - 12, width: long * (v - 50) / 50, height: 10, rx: 5, fill: bar }));
    svg.append(s('text', { x: W - 27, y: y + 1, 'text-anchor': 'end', 'font-size': 23, 'font-weight': 900, fill: text }, v === undefined ? '??' : String(v)));
  });
  const nick = s('text', { x: W / 2, y: top + 29 + 4 * 26 - 1, 'text-anchor': 'middle', 'font-size': 17, 'font-weight': 900, 'font-style': 'italic', fill: shooter ? mix(ink, '#3a1206', .62) : '#7fb2ff' }, open ? '' : `${card.wins} vitórias`); svg.append(nick);
  // Tampinha com a nota
  const x = 234, y = win.y + win.h - 39; svg.append(s('path', { d: cap(x + 2, y + 4, 40), fill: '#000', opacity: .38 }), s('path', { d: cap(x, y, 40), fill: `url(#${id}b)`, stroke: dark, 'stroke-width': 1 }), s('circle', { cx: x, cy: y, r: 33, fill: dark }), s('circle', { cx: x, cy: y, r: 30, fill: 'none', stroke: ink, 'stroke-width': 1.6 }),
    s('text', { x: x - 1, y: y + 11, 'text-anchor': 'middle', 'font-size': 41, 'font-weight': 900, 'font-style': 'italic', 'letter-spacing': -1, fill: shooter ? '#fff6e2' : '#cfeeff' }, total), s('text', { x, y: y + 24, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 800, fill: shooter ? ink : '#7fb2ff' }, 'nota'));
  if (!open) { // cadeado
    const g = s('g', { transform: `translate(${win.x + 38} ${win.y + win.h - 38})` }, s('path', { d: 'M-15 0V-13A15 15 0 0 1 15 -13V0', fill: 'none', stroke: '#04081c', 'stroke-width': 13 }), s('path', { d: 'M-15 0V-13A15 15 0 0 1 15 -13V0', fill: 'none', stroke: '#c4dcff', 'stroke-width': 7 }), s('rect', { x: -26, y: -3, width: 52, height: 41, rx: 8, fill: `url(#${id}b)`, stroke: '#04081c', 'stroke-width': 3 }), s('path', { d: 'M0 9a6 6 0 0 1 3.4 11L5 29H-5L-3.4 20A6 6 0 0 1 0 9Z', fill: '#04081c' })); svg.append(g);
  }
  return { svg, /** Assina a cartinha com o nick. */ sign(name: string) { if (open) nick.textContent = name; } };
}
