import { purseOf } from './purse.ts';
import { SHOOTERS, shooterOf, SUPREMAS, type ShooterId } from './shooters.ts';

/** Quem joga: nick (vazio vira "Jogador 1") e jogadeira. Sem tela aqui; vale para dois no mesmo celular e para cada um no seu. */
export type Profile = { nick: string; shooter: ShooterId };
export const NICK = 12, STARTERS: Profile[] = [{ nick: '', shooter: 'tradicional' }, { nick: '', shooter: 'leitosa' }];
/** Letras como a pessoa vê: um emoji composto conta uma. */
const letters = (text: string) => typeof Intl.Segmenter === 'function' ? Array.from(new Intl.Segmenter('pt-BR').segment(text), s => s.segment) : [...text];
/** Corta no limite e tira o que não se vê ou bagunça a linha: controles, direção do texto e pilhas de acentos. O texto só vai para a tela por `textContent`. */
export const cleanNick = (text: unknown, trim = true) => {
  const plain = String(text ?? '').normalize('NFC').replace(/[\p{Cc}\p{Zl}\p{Zp}\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/gu, '').replace(/(\p{M}{2})\p{M}+/gu, '$1').replace(/\s+/gu, ' ');
  // Uma "letra" não passa de 20 unidades: sequências falsas de emoji não furam o limite.
  const cut = letters(plain.trimStart()).filter(l => l.length <= 20).slice(0, NICK).join(''); return trim ? cut.trim() : cut;
};
/** Nomes para mostrar. Dois iguais ganham número, para as mensagens fazerem sentido. */
export const namesOf = (people: Profile[]) => { const list = people.map((p, i) => p.nick || `Jogador ${i + 1}`); return list.map((n, i) => list.findIndex(m => m.toLowerCase() === n.toLowerCase()) < i ? `${n} ${i + 1}` : n); };

const KEY = 'teco.jogadores';
export type Last = { people: Profile[]; stake: number };
/** O que foi usado na última partida deste aparelho, ou nada. Tudo é conferido: o texto guardado pode ter sido mexido. */
export function recall(players = 2, stakes = [3, 4, 7]): Last | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (!Array.isArray(v?.people) || v.people.length !== players || !stakes.includes(v.stake)) return null;
    const people: Profile[] = v.people.map((p: Partial<Profile> | null) => ({ nick: cleanNick(p?.nick), shooter: shooterOf([...SHOOTERS, ...SUPREMAS].find(s => s.id === p?.shooter)?.id).id })), names = namesOf(people);
    // Suprema só passa se este nick já a liberou.
    return { stake: v.stake, people: people.map((p, i) => (shooterOf(p.shooter).wins ?? 0) > purseOf(names[i]).wins ? { ...p, shooter: 'tradicional' } : p) };
  } catch { return null; }
}
export function remember(last: Last) { try { localStorage.setItem(KEY, JSON.stringify(last)); } catch { /* sem armazenamento */ } }
/** Conquista online: a suprema que esta vitória acabou de liberar, ou quantas faltam para a próxima. Só o servidor conta essas vitórias. */
export function conquest(wins: number, won: boolean): { freed?: string; next?: string } {
  const freed = won ? SUPREMAS.find(s => s.wins === wins)?.name : undefined, next = SUPREMAS.find(s => s.wins! > wins), left = next ? next.wins! - wins : 0;
  return { ...(freed && { freed }), ...(next && { next: `${left === 1 ? 'Falta 1 vitória' : `Faltam ${left} vitórias`} online para você liberar a ${next.name}.` }) };
}
