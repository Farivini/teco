import { SHOOTER_RADIUS } from './round.ts';
import type { Glass } from './marble.ts';

/**
 * Jogadeiras à escolha. A cartinha manda na física: cada número vira um parâmetro da simulação (`bodyOf`), e nada aqui é enfeite.
 * Todas têm a mesma nota geral. Ela é a média dos atributos com a Pancada contando em dobro, porque nas simulações foi o que
 * mais decidiu partida. O tamanho fica fora da nota: a maior acerta mais fácil e também é mais fácil de acertar.
 */
export type ShooterId = 'tradicional' | 'olho' | 'leitosa' | 'carambola' | 'cafezinho' | 'burcao' | 'acinho' | 'boitata' | 'boca' | 'trovoada';
export type Card = { pancada: number; embalo: number; efeito: number; firmeza: number };
/** O que a física recebe. mass: peso em relação à burquinha comum; glide: freio da terra; effect: curva e recuo; sway: tremor da mão. */
export type Body = { radius: number; mass: number; glide: number; effect: number; sway: number };
export type Shooter = { id: ShooterId; name: string; phrase: string; card: Card; /** raio em cm */ radius: number; body: Body; look: Glass; /** cor no placar, na mensagem e na moldura da cartinha */ ink: string; /** cor reserva, como a camisa de time: usada pelo segundo quando os dois escolhem a mesma */ spare: { look: Glass; ink: string }; /** só nas supremas: quantas vitórias liberam */ wins?: number };
export const ATTRIBUTES: { id: keyof Card; name: string; weight: number; tip: string }[] = [
  { id: 'pancada', name: 'Pancada', weight: 2, tip: 'Peso: empurra mais longe quem ela acerta' },
  { id: 'embalo', name: 'Embalo', weight: 1, tip: 'Rola mais com a mesma força' },
  { id: 'efeito', name: 'Efeito', weight: 1, tip: 'Curva mais aberta e Volta mais longa' },
  { id: 'firmeza', name: 'Firmeza', weight: 1, tip: 'Treme menos com força demais' },
];
/** Quanto cada ponto acima ou abaixo de 80 muda no parâmetro. Medido em simulação para um ponto valer parecido em todos. */
const RATE = { pancada: .015, embalo: -.035, efeito: .05, firmeza: -.06 }, EVEN = 80;
const scaled = (points: number, rate: number) => Math.round(Math.exp((points - EVEN) * rate) * 1e3) / 1e3;
export const bodyOf = (c: Card, radius: number): Body => ({ radius, mass: scaled(c.pancada, RATE.pancada), glide: scaled(c.embalo, RATE.embalo), effect: scaled(c.efeito, RATE.efeito), sway: scaled(c.firmeza, RATE.firmeza) });
export const note = (s: { card: Card }) => Math.round(ATTRIBUTES.reduce((n, a) => n + s.card[a.id] * a.weight, 0) / ATTRIBUTES.reduce((n, a) => n + a.weight, 0));
const make = (id: ShooterId, name: string, phrase: string, radius: number, [pancada, embalo, efeito, firmeza]: number[], look: Glass, ink: string, other: Partial<Glass>, spare: string): Shooter => { const card = { pancada, embalo, efeito, firmeza }; return { id, name, phrase, card, radius, body: bodyOf(card, radius), look, ink, spare: { look: { ...look, ...other }, ink: spare } }; };
export const SHOOTERS: Shooter[] = [
  make('tradicional', 'Tradicional', 'Vidro verde-azulado, liso. Boa em tudo, sem surpresa.', 1.5, [80, 80, 80, 80], { kind: 'lisa', tint: 0x3fbba6, ribbon: 0xeafff4, clear: .85, tilt: .4, wave: .3, glow: .8 }, '#3fbba6', { tint: 0xe39a2c, ribbon: 0xfff0cf }, '#f0ab3c'),
  make('olho', 'Olho de gato', 'Pequena: curva mais e volta mais longe, mas bate leve.', 1.4, [74, 80, 94, 78], { kind: 'olho', tint: 0xcfeee0, ribbon: 0xff7a00, second: 0xffd21a, clear: .40, tilt: 1.15, wave: .3, glow: .9 }, '#ff8a2b', { tint: 0xd6e6f2, ribbon: 0x1f7fd6, second: 0x74d6f2 }, '#58b4f2'),
  make('leitosa', 'Leitosa', 'Pesada: empurra bem quem acerta. Faz pouca curva.', 1.5, [87, 76, 74, 76], { kind: 'leite', tint: 0xf3eee4, ribbon: 0xc63a2c, second: 0x5a86c8, clear: .5, tilt: .5, wave: .3, glow: .35 }, '#ff7d6b', { ribbon: 0x1d8a4c, second: 0x2a2f38 }, '#5fcf8a'),
  make('carambola', 'Carambola', 'Rola longe com pouca força. A mão treme mais.', 1.5, [78, 94, 78, 72], { kind: 'estrela', tint: 0xe9f6b4, ribbon: 0x4c8a10, second: 0xffdf4a, clear: .45, tilt: 1.0, wave: .3, glow: .9 }, '#c3dd45', { tint: 0xffe2a0, ribbon: 0xb8480c, second: 0xffa524 }, '#ffc04a'),
  make('cafezinho', 'Cafezinho', 'Aguenta teco forte sem tremer. Rola menos.', 1.5, [86, 74, 66, 88], { kind: 'cafe', tint: 0x54230c, ribbon: 0xf6d6a4, second: 0xa8662f, clear: 1, tilt: .6, wave: .3, glow: .5 }, '#d59a62', { tint: 0xe6bf8c, ribbon: 0x4a210c, second: 0x7a431c, clear: .7 }, '#f3dcb4'),
  make('burcao', 'Burcão', 'A maior: acerta mais fácil e também é mais fácil de acertar.', 1.75, [84, 82, 70, 80], { kind: 'trancada', tint: 0xe3b9cf, ribbon: 0xfff3dc, second: 0x4d0a2c, clear: .8, tilt: .4, wave: .3, glow: .9 }, '#ee93bd', { tint: 0xb6c0ee, second: 0x141c5c }, '#a5adff'),
  make('acinho', 'Acinho', 'Aço de rolimã: pequena e pesada. Curva pouco.', 1.4, [92, 82, 62, 72], { kind: 'aco', tint: 0xa9adb3, ribbon: 0xffffff, clear: .5, tilt: .3, wave: .3, glow: .12 }, '#c3ccd6', { tint: 0xd8a848, ribbon: 0xfff0c8 }, '#e6bd55'),
];
/** Densidade em relação ao vidro comum: o peso da cartinha dividido pelo volume. */
export const density = (b: Body) => b.mass * (SHOOTER_RADIUS / b.radius) ** 3;

/** Cor e desenho de cada jogador. Se o segundo escolheu a mesma do primeiro, a dele vai na cor reserva; na física as duas são iguais. */
export const outfits = (kit: ShooterId[]) => {
  const used = new Set<unknown>();
  return kit.map((id, p) => {
    const s = shooterOf(id), own = kit.indexOf(id) < p ? s.spare : { look: s.look, ink: s.ink };
    // Com três ou mais iguais a reserva também repete: sobra a cor de uma jogadeira que ninguém trouxe. É só a aparência.
    const pick = used.has(own.look) ? SHOOTERS.filter(o => !kit.includes(o.id)).flatMap(o => [{ look: o.look, ink: o.ink }, o.spare]).find(o => !used.has(o.look)) ?? own : own; used.add(pick.look); return pick;
  });
};

/** Vitórias que liberam cada suprema (aprovado por Vinicius). */
const prize = (wins: number, s: Shooter): Shooter => ({ ...s, wins }), EVEN_CARD = [80, 80, 80, 80];
/**
 * Supremas: só mais bonitas, nunca mais fortes. Na física são iguais à Tradicional, número por número. Quem confere se o nick já
 * liberou é a tela (cards.ts) e o que se guarda (profile.ts).
 */
export const SUPREMAS: Shooter[] = [
  prize(3, make('boitata', 'Boitatá', 'A cobra de fogo que corre no escuro.', 1.5, EVEN_CARD, { kind: 'boitata', tint: 0x050a24, ribbon: 0x0a5cff, second: 0x58dcff, clear: .3, tilt: .5, wave: .3, glow: .7 }, '#6fb4ff', { tint: 0x04160a, ribbon: 0x0ea83c, second: 0x9cff7a }, '#7be59a')),
  prize(7, make('boca', 'Boca da Noite', 'A hora em que a rua acende as luzes.', 1.5, EVEN_CARD, { kind: 'boca', tint: 0x060b26, ribbon: 0x1c4fc0, second: 0xffa43a, clear: .3, tilt: .5, wave: .3, glow: .5 }, '#a9bcff', { tint: 0x1a0820, ribbon: 0xb0407c, second: 0xffd070 }, '#ff9cc4')),
  prize(15, make('trovoada', 'Trovoada', 'Céu fechado no fim da tarde.', 1.5, EVEN_CARD, { kind: 'trovoada', tint: 0x0a1230, ribbon: 0x2f62d8, second: 0xd8f4ff, clear: .3, tilt: .5, wave: .3, glow: .7 }, '#8fe6ff', { tint: 0x1a0a30, ribbon: 0x8a3fe0, second: 0xffe0ff }, '#d3a4ff')),
];
export const shooterOf = (id?: ShooterId) => SHOOTERS.find(s => s.id === id) ?? SUPREMAS.find(s => s.id === id) ?? SHOOTERS[0];
