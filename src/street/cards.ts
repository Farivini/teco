import type { WebGLRenderer } from 'three';
import './cards.css';
import { CARD, createArt, type Clip } from './art.ts';
import { CUT, frame } from './frame.ts';
import { cleanNick, type Profile } from './profile.ts';
import type { Purse } from './purse.ts';
import { SHOOTERS, SUPREMAS, shooterOf, type Shooter, type ShooterId } from './shooters.ts';

/**
 * Tela de nick e jogadeira de UMA pessoa. Não sabe quantas jogam: no mesmo celular quem chama duas vezes é duo.ts; pela internet,
 * cada aparelho chamará `ask` uma vez. O DOM desenha a moldura e os botões; a pintura (art.ts) vai no canvas da partida, por trás.
 */
export type Ask = { seat: string; note: string; profile: Profile; go: string; /** saquinho e vitórias de quem tem este nick */ purse: (nick: string) => Purse; /** jogadeira que o outro já pegou, para avisar da cor reserva */ other?: ShooterId; fixedNick?: boolean };
export type Answer = { profile: Profile; back: boolean };
export type Picker = ReturnType<typeof createPicker>;
const DECK: Shooter[] = [...SHOOTERS, ...SUPREMAS], LAST = DECK.length - 1;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; e.textContent = text; return e; };
const button = (cls: string, text: string, label?: string) => { const b = el('button', cls, text); b.type = 'button'; if (label) b.setAttribute('aria-label', label); return b; };
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export function createPicker(renderer: WebGLRenderer) {
  const calmly = matchMedia('(prefers-reduced-motion:reduce)'), art = createArt(renderer), root = el('section', 'picker'), stage = el('div', 'palco'), side = el('div', 'lado');
  const back = button('volta', '', 'Voltar'), title = el('h1'), about = el('p', 'aviso'), field = el('label', 'nick'), input = el('input'), bag = el('strong', 'saquinho'), phrase = el('p', 'frase'), row = el('div', 'fila'), go = button('main', ''), left = button('seta', '', 'Cartinha anterior'), right = button('seta', '', 'Próxima cartinha');
  root.id = 'picker'; root.hidden = true; root.setAttribute('aria-label', 'Escolha da jogadeira'); title.tabIndex = -1; phrase.setAttribute('aria-live', 'polite'); row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Todas as cartinhas'); left.dataset.to = 'left'; right.dataset.to = 'right'; stage.setAttribute('role', 'group'); stage.setAttribute('aria-label', 'Cartinhas');
  Object.assign(input, { type: 'text', autocomplete: 'off', spellcheck: false, enterKeyHint: 'done' }); input.setAttribute('autocapitalize', 'words'); field.append(el('span', '', 'Nick'), input, bag);
  const names = el('div'); names.append(title, about); const head = el('header'); head.append(back, names); side.append(head, field, phrase, row, go); stage.append(left, right); root.append(stage, side); document.body.append(root);

  const cards = DECK.map((card, i) => {
    const e = el('div', 'carta'), shine = el('i', 'brilho'), top = !!card.wins, pick = () => frame(card, locked ? '#3d8bff' : spare ? card.spare.ink : card.ink, locked), label = () => { thumb.classList.toggle('trancada', locked); thumb.setAttribute('aria-label', locked ? `${card.name}, bloqueada` : card.name); }; let spare = false, locked = top, drawn = pick(); shine.style.clipPath = CUT; e.append(drawn.svg, shine); if (top) e.classList.add('suprema'); stage.insertBefore(e, left);
    const thumb = button('', ''), pic = el('canvas'); pic.width = pic.height = 104; thumb.append(pic); label(); thumb.onclick = () => select(i); row.append(thumb);
    return { card, top, e, thumb, pic, motif: i - SHOOTERS.length, sign: (n: string) => drawn.sign(n), get locked() { return locked; }, get wear() { return spare ? card.spare : card; }, /** Cor normal ou reserva; trancada ou não. */ dress(to: boolean, wins: number) { const shut = (card.wins ?? 0) > wins; if (to === spare && shut === locked) return; spare = to; locked = shut; drawn = pick(); label(); e.replaceChild(drawn.svg, e.firstChild!); } };
  });
  let now = 0, x = 0, k = .8, step = 240, cx = 0, cy = 0, clip: Clip = { x: 0, y: 0, w: 1, h: 1 }, turn = .6, burn = 0, last = 0, painted = 0, dirty = true, seat = '', other: Ask['other'], done: ((a: Answer) => void) | null = null, shot = false;
  /** Dedo arrastando a fila de cartinhas. */
  let drag: { id: number; from: number; x: number; at: number; t: number; speed: number; moved: boolean } | null = null;

  function select(i: number) {
    now = clamp(i, 0, LAST); const c = cards[now], same = !c.locked && other === c.card.id, lack = (c.card.wins ?? 0) - wins; dirty = true;
    cards.forEach((o, j) => { o.thumb.setAttribute('aria-pressed', String(j === now)); o.e.classList.toggle('agora', j === now); o.e.setAttribute('aria-hidden', String(j !== now)); });
    phrase.textContent = c.locked ? `${c.card.phrase} Libera com ${c.card.wins} vitórias: ${lack === 1 ? 'falta 1' : `faltam ${lack}`}.` : same ? 'Vocês dois com a mesma: a sua vai na cor reserva.' : c.card.phrase;
    go.disabled = c.locked; go.textContent = c.locked ? 'Bloqueada' : label; left.disabled = !now; right.disabled = now === LAST; root.dataset.card = c.card.id; root.style.setProperty('--mine', c.locked ? '#5aa8ff' : c.wear.ink);
    if (calmly.matches) x = now;
  }
  let label = 'Pronto';
  /** O que depende do nick: assinatura, saquinho e quais supremas ele já liberou. */
  let wins = 0, purse: Ask['purse'] | undefined;
  const sign = () => {
    const nick = cleanNick(input.value), own = purse?.(nick); wins = own?.wins ?? 0; cards.forEach(c => { c.dress(other === c.card.id, wins); c.sign(nick || seat); });
    if (own) { bag.textContent = String(own.marbles); bag.setAttribute('aria-label', `Saquinho: ${own.marbles}`); } select(now);
  };
  function measure() {
    const r = stage.getBoundingClientRect(); if (!r.width) return; const wide = r.width < innerWidth; k = Math.min((r.height - (wide ? 34 : 12)) / CARD.h, r.width * .78 / CARD.w, 1.25); step = CARD.w * k * (r.width > 420 ? .98 : .94); cx = r.left + r.width / 2; cy = r.top + r.height / 2 + (wide ? 9 : 0); clip = { x: r.left, y: 0, w: r.width, h: innerHeight };
    for (const { e } of cards) { e.style.width = `${CARD.w * k}px`; e.style.height = `${CARD.h * k}px`; e.style.marginLeft = `${-CARD.w * k / 2}px`; e.style.marginTop = `${cy - r.top - r.height / 2 - CARD.h * k / 2}px`; } dirty = true;
  }
  const near = (i: number) => clamp(1 - Math.abs(i - x), 0, 1), scale = (i: number) => .86 + .14 * near(i);
  function layout() { cards.forEach(({ e }, i) => { const d = i - x, far = Math.abs(d) > 1.9; e.style.visibility = far ? 'hidden' : 'visible'; if (!far) e.style.transform = `translate3d(${(d * step).toFixed(2)}px,0,0) scale(${scale(i).toFixed(4)})`; }); }
  function paint() {
    art.begin(clamp(x - SHOOTERS.length + 1, 0, 1)); art.clip(clip); const lit = cards.map((_, i) => i).filter(i => Math.abs(i - x) <= 1.9).sort((a, b) => near(a) - near(b));
    for (const i of lit) {
      const c = cards[i], pose = { x: cx + (i - x) * step, y: cy, k: k * scale(i) }, wear = c.wear, mine = i === now;
      // Só a suprema que está na frente queima; as vizinhas ficam com a chama parada.
      if (c.top) { const t = mine ? burn : 1.3 + i; art.halo(pose, .55 + .45 * near(i), t, .21 * i); art.suprema(pose, c.motif, t); }
      else { art.halo(pose, 0, 0, 0); art.shooter(pose, wear.look, c.card.radius, wear.ink, mine ? turn : .6, (i - x) * 2.2, .137 * i); }
    }
    art.end();
  }
  function photos() { shot = true; art.begin(0); for (const c of cards) art.photo(c.pic, c.top ? { motif: c.motif } : { look: c.card.look, radius: c.card.radius }); art.end(); }
  /** Um quadro da tela. Com ela fechada não faz nada. `again`: alguém usou o canvas, redesenha já. */
  function tick(t: number, again = false) {
    if (root.hidden) return; if (again) dirty = true; const dt = Math.min(.05, (t - last) / 1000); last = t;
    if (!drag && x !== now) { x += (now - x) * (1 - Math.exp(-dt * 13)); if (Math.abs(x - now) < .002) x = now; dirty = true; }
    // Parada, a cena anda a 30 quadros por segundo; no dedo, no ritmo da tela.
    const idle = !dirty; if (idle && (calmly.matches || t - painted < 31)) return; if (!calmly.matches) { const gap = Math.min(.05, (t - painted) / 1000); if (cards[now].top) burn += gap; else turn += gap * .8; } painted = t; dirty = false; layout(); paint();
  }
  function finish(goBack: boolean) { const c = cards[now]; if (!done || !goBack && c.locked) return; const answer = { profile: { nick: cleanNick(input.value), shooter: c.locked ? chosen : c.card.id }, back: goBack }, to = done; done = null; input.blur(); to(answer); }
  let chosen: ShooterId = 'tradicional';

  go.onclick = () => finish(false); back.onclick = () => finish(true); left.onclick = () => select(now - 1); right.onclick = () => select(now + 1);
  // Enquanto se compõe uma letra (acento, emoji) o campo não é mexido.
  input.addEventListener('input', e => { if (!(e as InputEvent).isComposing) { const v = cleanNick(input.value, false); if (v !== input.value) input.value = v; } sign(); }); input.addEventListener('compositionend', () => { input.value = cleanNick(input.value, false); sign(); });
  input.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') input.blur(); });
  root.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); select(now + (e.key === 'ArrowLeft' ? -1 : 1)); } else if (e.key === 'Escape') finish(true); });
  stage.addEventListener('pointerdown', e => { if (drag || e.button !== 0 || (e.target as Element).closest('button')) return; input.blur(); stage.setPointerCapture(e.pointerId); drag = { id: e.pointerId, from: e.clientX, x, at: e.clientX, t: e.timeStamp, speed: 0, moved: false }; });
  stage.addEventListener('pointermove', e => {
    if (drag?.id !== e.pointerId) return; const dx = e.clientX - drag.from, dt = e.timeStamp - drag.t; if (Math.abs(dx) > 8) drag.moved = true; if (dt > 0) { drag.speed = drag.speed * .5 + (e.clientX - drag.at) / dt * .5; drag.at = e.clientX; drag.t = e.timeStamp; }
    const to = drag.x - dx / step; x = to < 0 ? to * .3 : to > LAST ? LAST + (to - LAST) * .3 : to; dirty = true;
  });
  const drop = (e: PointerEvent, cancelled = false) => {
    if (drag?.id !== e.pointerId) return; const d = drag; drag = null; if (cancelled) return select(Math.round(x));
    if (!d.moved) { const off = (e.clientX - cx) / step; return select(Math.abs(off) > .5 ? now + Math.sign(off) : now); }
    // Um peteleco leva à vizinha mesmo que o dedo tenha andado pouco; arrastar longe passa no máximo duas.
    const speed = e.timeStamp - d.t < 90 ? d.speed : 0, start = Math.round(d.x), to = clamp(Math.round(x - speed * 160 / step), start - 2, start + 2); select(to === start && Math.abs(speed) > .35 ? start - Math.sign(speed) : to);
  };
  stage.addEventListener('pointerup', drop); stage.addEventListener('pointercancel', e => drop(e, true)); stage.addEventListener('lostpointercapture', e => drop(e, true)); addEventListener('resize', () => { if (!root.hidden) requestAnimationFrame(measure); });

  return {
    get open() { return !root.hidden; }, /** Cartinha andando ou no dedo: hora ruim para trabalho pesado. */ get busy() { return !!drag || x !== now; }, tick,
    /** Compila tudo com o menu ainda na frente; até lá, abrir a tela só demora um pouco mais. */
    prepare: () => art.prepare(SHOOTERS.map(s => ({ look: s.look, radius: s.radius }))),
    /** Abre por cima da partida. Chame logo depois de desenhar a rua: ela vira o fundo. */
    show() { if (!root.hidden) return; art.backdrop(); if (!shot) photos(); root.hidden = false; document.body.classList.add('picking'); last = painted = performance.now(); },
    hide() { root.hidden = true; document.body.classList.remove('picking'); },
    ask(a: Ask) {
      seat = a.seat; other = a.other; label = a.go; chosen = a.profile.shooter; title.textContent = a.seat; about.textContent = a.note; input.placeholder = a.seat; input.value = a.profile.nick; input.readOnly = !!a.fixedNick; purse = a.purse; sign();
      const i = DECK.indexOf(shooterOf(chosen)); measure(); if (!calmly.matches) x = clamp(i + 1.6, 0, LAST); select(i); layout(); title.focus({ preventScroll: true }); return new Promise<Answer>(resolve => { done = resolve; });
    },
  };
}
