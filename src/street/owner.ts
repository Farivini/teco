import { cleanNick } from './profile.ts';
import { change, FIRST, purseOf, purses } from './purse.ts';

/**
 * Página do dono: `rua.html?dono`. Põe e tira burquinhas dos saquinhos DESTE aparelho. Não tem senha de propósito: sem servidor,
 * uma senha aqui só fingiria segurança. O controle de verdade vem com o jogo pela internet.
 */
export function openOwner() {
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; e.textContent = text; return e; };
  const button = (text: string, label: string, run: () => void, cls = 'plain') => { const b = el('button', cls, text); b.type = 'button'; b.setAttribute('aria-label', label); b.onclick = run; return b; };
  const root = el('section', 'card'), list = el('div', 'lista'), field = el('input'), add = el('div', 'row'); root.id = 'owner'; root.setAttribute('aria-label', 'Saquinhos');
  const give = (name: string, n: number) => { change(name, n); draw(); };
  function draw() {
    list.replaceChildren(...purses().map(({ name, marbles, wins }) => { const row = el('div', 'saco'), who = el('span', '', name); who.append(el('small', '', `${wins} ${wins === 1 ? 'vitória' : 'vitórias'}`)); row.append(who, button('−1', `Tirar 1 de ${name}`, () => give(name, -1)), el('b', '', String(marbles)), button('+1', `Dar 1 para ${name}`, () => give(name, 1)), button('+5', `Dar 5 para ${name}`, () => give(name, 5))); return row; }));
    if (!list.childElementCount) list.append(el('p', '', 'Ninguém jogou neste aparelho ainda. Ponha o nick de cada um.'));
  }
  Object.assign(field, { type: 'text', autocomplete: 'off', placeholder: 'Nick novo', enterKeyHint: 'done' }); field.setAttribute('aria-label', 'Nick novo');
  const join = () => { const name = cleanNick(field.value); if (!name) return; field.value = ''; change(purseOf(name).name, 0); draw(); }; field.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') join(); };
  add.append(field, button('Pôr na lista', 'Pôr na lista', join));
  const end = el('div', 'row'); end.append(button('+5 para todos', 'Dar 5 para todos', () => { purses().forEach(p => change(p.name, 5)); draw(); }), button('Pronto', 'Pronto', () => root.remove(), 'main'));
  root.append(el('h1', '', 'Saquinhos'), el('p', '', `Vale para este aparelho. Nick novo começa com ${FIRST}.`), list, add, end); document.body.append(root); draw();
}
