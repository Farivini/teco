import { depthAt, FOCAL, groundAt } from './view.ts';

/**
 * Terreno da partida: relevo, pedras e meio-fio. É a única fonte tanto da malha quanto dos colisores,
 * então o que se vê é o que a burquinha sente. Medidas em cm, sem dependência de tela.
 */
export const ARENA = { x: 0, z: -135, halfX: 165, halfZ: 185, corner: 60 };
/** Círculo de giz e linha de onde se joga no começo (centro da jogadeira na mão). */
export const RING = { x: -1.2, z: -151, radius: 32 }, LINE = { x: -.3, z: -21.1 };
/** O casario foi montado em torno da vista de referência; ampliado, a mesma vista ganha portas e muros do tamanho de gente. */
export const TOWN = 3.4;
export const CURB = { height: 5, width: 5 };
/** Lado da célula da matriz de alturas. */
export const CELL = 2.5;
export type Stone = { x: number; y: number; z: number; size: number; turn: [number, number, number] };

/** Distância até a face interna do meio-fio: positiva dentro da área. */
export function room(x: number, z: number) {
  const qx = Math.abs(x - ARENA.x) - ARENA.halfX + ARENA.corner, qz = Math.abs(z - ARENA.z) - ARENA.halfZ + ARENA.corner;
  return ARENA.corner - Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) - Math.min(Math.max(qx, qz), 0);
}
const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
function lattice(x: number, z: number) { let h = Math.imul(x, 374761393) + Math.imul(z, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 2147483648 - 1; }
function wave(x: number, z: number) {
  const i = Math.floor(x), j = Math.floor(z), f = (t: number) => t * t * t * (t * (t * 6 - 15) + 10), u = f(x - i), v = f(z - j);
  const a = lattice(i, j), b = lattice(i + 1, j), c = lattice(i, j + 1), d = lattice(i + 1, j + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
/** Altura do chão; fora da área, a da calçada. Plano sob a mão na marca inicial e junto ao meio-fio; a inclinação nunca vence o atrito de uma burquinha parada. */
export function height(x: number, z: number) {
  const edge = room(x, z); if (edge <= 0) return edge < -CURB.width * .9 ? CURB.height - .35 : 0;
  const hand = Math.hypot(x, Math.max(0, -21 - z, z - 14));
  return (wave(x / 60 + 7.1, z / 60 + 1.7) * 1.5 + wave(x / 25 + 3.3, z / 25 + 8.1) * 1.05 + wave(x / 11 + 40.7, z / 11 + 2.9) * .34) * smooth(9, 26, hand) * smooth(0, 16, edge);
}
/**
 * Quanto a mão precisa subir para jogar deste ponto nesta direção: o meio-fio ou outra bolinha atrás da jogadeira
 * ocupa o lugar do punho, então ele se apoia em cima.
 */
export function lift(x: number, z: number, angle: number, others: { x: number; z: number; radius: number }[] = []) {
  const dx = Math.sin(angle), dz = -Math.cos(angle); let space = Infinity, up = 0;
  for (let back = 3; back <= 15; back += 3) for (const side of [-5, 0, 7]) space = Math.min(space, room(x - dx * back - dz * side, z - dz * back + dx * side));
  up = CURB.height * (1 - smooth(0, 4, space));
  // lombada sob o punho: a mão assenta no ponto mais alto
  const here = height(x, z); for (let back = 0; back <= 12; back += 4) for (const side of [-4, 0, 5]) { const px = x - dx * back - dz * side, pz = z - dz * back + dx * side; if (room(px, pz) > 0) up = Math.max(up, height(px, pz) - here); }
  for (const o of others) {
    const ox = o.x - x, oz = o.z - z, back = -(ox * dx + oz * dz), side = -ox * dz + oz * dx, gap = Math.hypot(Math.max(0, -back, back - 15), Math.max(0, -5 - side, side - 7)) - o.radius;
    up = Math.max(up, (o.radius * 2 + .3) * (1 - smooth(0, 3, gap)));
  }
  return up;
}
export function slope(x: number, z: number) { const e = .5; return { x: (height(x + e, z) - height(x - e, z)) / (2 * e), z: (height(x, z + e) - height(x, z - e)) / (2 * e) }; }

function random(seed: number) { let x = seed; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; }; }
/** As primeiras pedras copiam a imagem de referência (coluna, linha, raio em pixels); as demais são sorteadas uma única vez. */
export const STONES: Stone[] = (() => {
  const rand = random(4177), px: [number, number, number][] = [[445, 797, 17], [345, 756, 15], [375, 664, 14], [1267, 689, 15], [1135, 649, 16], [1545, 746, 17], [1378, 786, 15], [1478, 581, 15], [1290, 550, 10], [495, 602, 11], [1437, 523, 14], [1258, 437, 15], [560, 832, 12], [905, 505, 5], [1060, 900, 10], [250, 880, 12], [640, 420, 5], [1200, 470, 6]];
  const list = px.map(([x, y, r]) => { const g = groundAt(x, y); return { x: g.x, z: g.z, size: r * depthAt(-g.z) / FOCAL }; });
  for (let i = 0; i < 330; i++) list.push({ x: ARENA.x + (rand() * 2 - 1) * (ARENA.halfX + 60), z: ARENA.z + (rand() * 2 - 1) * (ARENA.halfZ + 60), size: .16 + rand() * rand() * rand() * 1.05 });
  return list.map(({ x, z, size }) => ({ x, y: height(x, z) + size * .25, z, size, turn: [rand() * .6, rand() * 6, rand() * .6] as [number, number, number] })).filter(s => {
    const edge = room(s.x, s.z), toRing = Math.hypot(s.x - RING.x, s.z - RING.z) - RING.radius;
    if (Math.abs(s.x - LINE.x) < 9 && s.z > LINE.z - 22 && s.z < LINE.z + 30) return false; // lugar da mão
    if (toRing < 3 && s.size > .34) return false; // dentro do círculo só cascalho: a turma limpa antes de jogar
    return edge > s.size + .4 || edge < -CURB.width - s.size - .4;
  });
})();
/** Deformação da pedra a partir de uma esfera unitária, e o achatamento aplicado depois. */
export const STONE_SCALE = [1, .62, .85] as const;
export function stoneShape(x: number, y: number, z: number): [number, number, number] { const s = 1 + .13 * Math.sin(x * 3.1 + 1) * Math.cos(z * 2.7) + .08 * Math.sin(y * 5 + x * 2); return [x * s, y * s, z * s]; }
/** Abaixo disso é cascalho: só desenho. */
export const SOLID_STONE = .3;
export const solidStones = STONES.filter(s => s.size >= SOLID_STONE && room(s.x, s.z) > 0);

/** Contorno interno do meio-fio em passos curtos, com a normal para fora e o comprimento percorrido. */
export function curbPath(step = 6) {
  const { x, z, halfX, halfZ, corner: r } = ARENA, points: { x: number; z: number; nx: number; nz: number; run: number }[] = [];
  const add = (px: number, pz: number, nx: number, nz: number) => { const last = points.at(-1); points.push({ x: px, z: pz, nx, nz, run: last ? last.run + Math.hypot(px - last.x, pz - last.z) : 0 }); };
  for (let side = 0; side < 4; side++) { // canto, depois a reta até o próximo canto
    const sx = side === 0 || side === 3 ? 1 : -1, sz = side < 2 ? 1 : -1, cx = x + sx * (halfX - r), cz = z + sz * (halfZ - r), n = Math.ceil(r * Math.PI / 2 / step);
    for (let i = 0; i <= n; i++) { const a = (side + i / n) * Math.PI / 2, nx = Math.cos(a), nz = Math.sin(a); add(cx + nx * r, cz + nz * r, nx, nz); }
  }
  const first = points[0]; add(first.x, first.z, first.nx, first.nz); return points;
}
