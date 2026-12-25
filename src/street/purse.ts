/**
 * Saquinho e vitórias de cada nick, guardados neste aparelho (regras de Vinicius): começa com 5; o que ganha e perde acumula de uma
 * partida para a outra; quem fica com zero recebe 5 no dia seguinte, e quem tem alguma fica com o que tem. Na internet isto muda para
 * o servidor, porque aqui qualquer um com o aparelho na mão consegue mexer.
 */
export const FIRST = 5, FULL_BAG = 999;
export type Purse = { name: string; marbles: number; wins: number; /** dia (aaaa-mm-dd) em que ficou com zero */ empty?: string };
const KEY = 'teco.saquinhos', same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
/** O dia no relógio do aparelho. */
export const today = () => { const d = new Date(), two = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
const whole = (v: unknown) => Math.max(0, Math.min(FULL_BAG, Math.floor(Number(v)) || 0));
/** Todos os saquinhos deste aparelho, já com os 5 de hoje para quem estava com zero desde outro dia. */
export function purses(day = today()): Purse[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); if (!Array.isArray(v)) return [];
    return v.filter(p => typeof p?.name === 'string' && p.name).map(p => { const marbles = whole(p.marbles), wins = whole(p.wins), empty = typeof p.empty === 'string' ? p.empty : day; return marbles ? { name: p.name, marbles, wins } : empty !== day ? { name: p.name, marbles: FIRST, wins } : { name: p.name, marbles: 0, wins, empty }; });
  } catch { return []; }
}
const keep = (list: Purse[]) => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* sem armazenamento: vale só para esta partida */ } };
export const purseOf = (name: string, day = today()): Purse => purses(day).find(p => same(p.name, name)) ?? { name, marbles: FIRST, wins: 0 };
/** Soma ou tira burquinhas e vitórias. Devolve como ficou. */
export function change(name: string, marbles: number, wins = 0, day = today()): Purse {
  const list = purses(day), old = purseOf(name, day), left = whole(old.marbles + marbles), now: Purse = { name: old.name, marbles: left, wins: whole(old.wins + wins), ...(!left && { empty: old.empty ?? day }) };
  keep(list.some(p => same(p.name, name)) ? list.map(p => same(p.name, name) ? now : p) : [...list, now]); return now;
}
