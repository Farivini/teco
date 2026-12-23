import * as THREE from 'three';
import { at, project, rayAt, size, EYE } from './view.ts';
import { blob, bone, distance, groupDistance, trace, type Group, type Shape } from './sdf.ts';

/** Marco anatômico: pixel x, pixel y na referência, profundidade (cm) e raio (px). */
type Mark = [x: number, y: number, depth: number, radius: number];
const P = (m: Mark | [number, number, number]) => at(m[0], m[1], m[2]);
const R = (m: Mark) => size(m[3], m[2]);
const phalanx = (a: Mark, b: Mark, k: number) => bone(P(a), P(b), R(a), R(b), k);

export const MARBLE: Mark = [827, 577, 24.2, 27.5];
export const gripCenter = P(MARBLE);
export const shooterRadius = R(MARBLE);
/** `reto`: na dobra do indicador, mão quase fechada. `volta` e `curva`: mão aberta, com o médio segurando a burquinha. */
export type Grip = 'reto' | 'volta' | 'curva';

const FINGERS: Record<'index' | 'middle' | 'ring' | 'pinky', [Mark, Mark, Mark, Mark]> = {
  index: [[852, 606, 28.6, 33], [768, 622, 28.4, 33], [777, 588, 26.4, 32], [785, 557, 25.2, 31]],
  middle: [[852, 640, 25.6, 37], [752, 628, 23.4, 37], [760, 611, 20.6, 38], [812, 616, 19.2, 34.5]],
  ring: [[845, 700, 23.8, 37], [729, 690, 22.6, 37], [732, 674, 19.9, 38], [787, 689, 18.7, 34.5]],
  pinky: [[790, 792, 19.8, 42], [705, 767, 20.4, 35], [704, 742, 19.0, 35.5], [740, 742, 18.2, 32]],
};
const THUMB: [Mark, Mark, Mark] = [[985, 576, 21.9, 48], [902, 577, 23.5, 34], [853, 591, 22.75, 25]];
const WRIST: Mark = [972, 786, 17.7, 112], ARM: Mark = [1312, 1070, 12.3, 200];
/** Eixo punho → cotovelo e posição do punho sobre ele, usados pelas pregas da pele. */
export const ARM_AXIS = P(ARM).sub(P(WRIST)).normalize(), WRIST_AT = P(WRIST).dot(ARM_AXIS);

export function handGroups(): Group[] {
  const toCamera = (x: number, y: number) => rayAt(x, y).normalize().negate();
  const facing = (x: number, y: number, z: number, r: [number, number], deep: number, k: number, tilt = 0) => {
    const n = toCamera(x, y), right = new THREE.Vector3(1, 0, 0).applyAxisAngle(n, THREE.MathUtils.degToRad(tilt));
    // eixos: horizontal da imagem, vertical da imagem, profundidade
    return blob(at(x, y, z), [size(r[0], z), size(r[1], z), deep], k, right, new THREE.Vector3().crossVectors(n, right).normalize());
  };
  const wrist = P(WRIST), arm = P(ARM), dir = arm.clone().sub(wrist).normalize();
  const elbow = arm.clone().addScaledVector(dir, 17); elbow.y = Math.max(4.6, elbow.y);
  const palm: Group = { name: 'palm', join: .22, shapes: [
    bone(wrist, arm, R(WRIST), R(ARM), 1.1), bone(arm, elbow, R(ARM), 4.5, 1.2),
    facing(958, 622, 20.9, [97, 88], 2.2, 1.0, 14), // eminência tenar
    facing(982, 572, 21.3, [58, 54], 1.7, 1.0), // articulação do polegar
    phalanx([915, 640, 20.6, 60], [902, 706, 19.9, 44], .9), // tenar desce até o punho
    phalanx([1000, 600, 21.2, 44], [1022, 690, 19.0, 46], 1.0),
    facing(828, 816, 18.6, [63, 80], 1.85, 1.0, -14), // hipotenar
    facing(846, 846, 18.4, [66, 50], 1.5, 1.0),
    phalanx([840, 760, 19.5, 44], [900, 772, 18.7, 62], 1.1),
    phalanx([775, 792, 19.7, 38], [835, 765, 19.6, 46], .9),
    phalanx([778, 742, 21.6, 34], [830, 728, 21.4, 44], .8),
    facing(868, 678, 22.6, [84, 74], 1.9, .8), // metacarpo ao fundo
    phalanx([852, 640, 25.6, 37], [880, 680, 22.8, 62], .8),
    phalanx([845, 700, 23.8, 37], [850, 730, 21.2, 54], .8),
    // tendões flexores no punho
    phalanx([912, 762, 16.0, 15], [1085, 935, 12.60, 22], .45),
    phalanx([982, 716, 16.2, 15], [1165, 876, 12.92, 22], .45),
    phalanx([1040, 690, 17.2, 18], [1245, 838, 13.85, 25], .6),
    phalanx([850, 846, 18.4, 48], [935, 846, 17.6, 84], 1.1),
    phalanx([960, 676, 19.7, 50], [1010, 716, 18.5, 74], .9),
  ] };
  const thumb: Group = { name: 'thumb', join: .5, shapes: [
    phalanx(THUMB[0], THUMB[1], .6), phalanx(THUMB[1], THUMB[2], .35),
  ] };
  const finger = (name: string, [mcp, pip, dip, tip]: [Mark, Mark, Mark, Mark], join: number): Group => {
    const pad: Mark = [(dip[0] + tip[0] * 2) / 3, (dip[1] + tip[1] * 2) / 3 + 2, (dip[2] + tip[2] * 2) / 3 + .1, tip[3] * 1.01];
    return { name, join, shapes: [
      phalanx(mcp, pip, .35), phalanx(pip, [dip[0], dip[1], dip[2], dip[3] * .97], .35), phalanx([dip[0], dip[1], dip[2], dip[3] * .985], tip, .3),
      blob(P(pad), [R(pad), R(pad), R(pad)], .3),
    ] };
  };
  return [palm, thumb, finger('index', FINGERS.index, .2), finger('middle', FINGERS.middle, .24), finger('ring', FINGERS.ring, .24), finger('pinky', FINGERS.pinky, .26)];
}

/**
 * Vincos: largura e profundidade em cm, escurecimento. `line` é desenhada sobre a vista de referência e projetada na pele;
 * `path` são pontos em 3D, levados à pele no sentido contrário a `out`.
 */
type Crease = { on?: string; line: [number, number][]; path?: { points: THREE.Vector3[]; out: THREE.Vector3 }; width: number; depth: number; dark: number };
const CREASES: Crease[] = [
  { line: [[846, 690], [850, 716], [862, 734], [882, 743], [902, 736], [930, 712], [962, 690]], width: .12, depth: .10, dark: .40 },
  { line: [[905, 742], [890, 768], [878, 800], [873, 832], [876, 862], [889, 896]], width: .14, depth: .12, dark: .55 },
  { line: [[918, 752], [904, 782], [894, 815], [892, 848], [900, 880]], width: .09, depth: .035, dark: .22 },
  { line: [[940, 706], [975, 684], [1012, 668], [1040, 664]], width: .07, depth: .03, dark: .20 },
  { line: [[945, 718], [985, 696], [1025, 680], [1058, 682]], width: .06, depth: .025, dark: .16 },
  { line: [[950, 732], [992, 710], [1035, 694], [1070, 698]], width: .06, depth: .022, dark: .14 },
  { line: [[752, 772], [741, 792], [735, 812], [738, 826]], width: .09, depth: .07, dark: .5 },
  { line: [[765, 778], [757, 802], [757, 828], [764, 846]], width: .10, depth: .08, dark: .5 },
  { line: [[690, 795], [708, 789], [726, 776]], width: .08, depth: .05, dark: .4 },
  { on: 'middle', line: [[771, 577], [757, 583], [748, 598], [747, 620], [752, 640]], width: .07, depth: .028, dark: .24 },
  { on: 'middle', line: [[762, 577], [750, 583], [742, 594]], width: .05, depth: .018, dark: .15 },
  { on: 'ring', line: [[738, 640], [723, 650], [716, 666], [717, 690], [724, 706]], width: .07, depth: .028, dark: .24 },
  { on: 'ring', line: [[729, 640], [716, 648], [709, 660]], width: .05, depth: .018, dark: .15 },
  { on: 'pinky', line: [[700, 708], [688, 718], [682, 733], [684, 754], [692, 768]], width: .07, depth: .026, dark: .22 },
  { line: [[858, 573], [864, 582], [866, 594]], width: .06, depth: .03, dark: .25 },
  { line: [[851, 578], [857, 588]], width: .05, depth: .02, dark: .2 },
  { line: [[868, 632], [880, 668], [905, 690], [925, 695]], width: .08, depth: .015, dark: .08 },
];
/** Unhas: cantos na imagem — base/topo, ponta/topo, ponta/base, base/base — ou, com `back`, traçadas de fora para dentro. `soft` tem borda mais clara; `seat` acompanha a polpa desse dedo. */
type Nail = { finger: string; corners: [number, number][]; round: number; back?: { centre: THREE.Vector3; along: THREE.Vector3; out: THREE.Vector3; half: [number, number] }; bone: number; soft?: boolean; seat?: string };
const NAILS: Nail[] = [
  { finger: 'middle', bone: 0, corners: [[790, 598], [836, 598], [821, 638], [791, 632]], round: 3.2 },
  { finger: 'ring', bone: 0, corners: [[767, 666], [813, 671], [796, 711], [765, 700]], round: 3.2 },
  { finger: 'pinky', bone: 0, corners: [[723, 717], [758, 716], [745, 750], [721, 744]], round: 3.2 },
  { finger: 'index', bone: 2, soft: true, corners: [[762, 549], [784, 528], [789, 543], [771, 566]], round: 2.4 },
];
/** Variações de cor da pele: sem z, em coordenadas da referência; com z, em cm no espaço da mão. */
type Flush = [x: number, y: number, radius: number, colour: [number, number, number], strength: number, z?: number];
const FLUSH: Flush[] = [
  [838, 622, 34, [1.10, .74, .62], .8], [812, 696, 34, [1.10, .74, .62], .8], [766, 746, 30, [1.10, .74, .62], .8], [800, 545, 28, [1.08, .80, .68], .6],
  [765, 640, 40, [1.03, .84, .76], .4], [735, 705, 40, [1.03, .84, .76], .4], [858, 800, 60, [1.05, .86, .82], .7], [835, 870, 55, [1.03, .84, .78], .5],
  [960, 610, 70, [.96, .93, .93], .5], [1110, 800, 150, [1.03, 1.04, 1.0], .6], [800, 790, 40, [1.06, 1.02, .98], .5],
];

const FAR_GAP = 9;
/** Oclusão: distância (cm) e peso de cada amostra. */
const OCCLUSION = [[.18, .20], [.45, .30], [1.0, .32], [1.9, .30]];
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const joined = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * h * k / 6; };
/** Trabalho em fatias: quem consome decide quando parar para respirar. */
type Work<T> = Generator<void, T, void>;
/** A mesma malha de `polygonize`, em fatias. */
function* surface(groups: Group[], step: number): Work<{ geometry: THREE.BufferGeometry; sample(x: number, y: number, z: number): number }> {
  const all = new THREE.Box3(); for (const g of groups) for (const s of g.shapes) all.union(new THREE.Box3(s.min, s.max));
  const { min } = all.expandByScalar(step * 4), [nx, ny, nz] = all.getSize(new THREE.Vector3()).toArray().map(v => Math.ceil(v / step) + 1);
  const plane = nx * ny, grid = new Float32Array(plane * nz).fill(FAR_GAP), local = new Float32Array(grid.length), clip = (v: number, hi: number) => Math.max(0, Math.min(hi, v)); yield;
  const range = (a: THREE.Vector3, b: THREE.Vector3, pad: number) => [
    clip(Math.floor((a.x - pad - min.x) / step), nx - 1), clip(Math.ceil((b.x + pad - min.x) / step), nx - 1), clip(Math.floor((a.y - pad - min.y) / step), ny - 1),
    clip(Math.ceil((b.y + pad - min.y) / step), ny - 1), clip(Math.floor((a.z - pad - min.z) / step), nz - 1), clip(Math.ceil((b.z + pad - min.z) / step), nz - 1)];
  for (const g of groups) {
    const box = new THREE.Box3(); for (const s of g.shapes) box.union(new THREE.Box3(s.min, s.max));
    const G = range(box.min, box.max, 1);
    for (let k = G[4]; k <= G[5]; k++) for (let j = G[2]; j <= G[3]; j++) local.fill(FAR_GAP, k * plane + j * nx + G[0], k * plane + j * nx + G[1] + 1);
    yield;
    for (const s of g.shapes) {
      const R = range(s.min, s.max, Math.max(.45, s.blend));
      for (let k = R[4]; k <= R[5]; k++) for (let j = R[2]; j <= R[3]; j += 20) { fillRows(local, s, R, k, j, plane, nx, min, step); yield; }
    }
    for (let k = G[4]; k <= G[5]; k++) { for (let j = G[2]; j <= G[3]; j++) for (let i = G[0], q = k * plane + j * nx + i; i <= G[1]; i++, q++) if (local[q] < 3) grid[q] = joined(grid[q], local[q], g.join); if (!(k & 7)) yield; }
  }
  const cell = new Map<number, number>(), pos: number[] = [], index: number[] = [], off = [0, 1, nx, nx + 1, plane, plane + 1, plane + nx, plane + nx + 1];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) for (let i = 0, q = k * plane + j * nx; i < nx - 1; i++, q++) {
      let mask = 0; for (let c = 0; c < 8; c++) if (grid[q + off[c]] < 0) mask |= 1 << c;
      if (mask === 0 || mask === 255) continue;
      let x = 0, y = 0, z = 0, n = 0;
      for (const [a, b] of edges) {
        if (((mask >> a) & 1) === ((mask >> b) & 1)) continue;
        const va = grid[q + off[a]], vb = grid[q + off[b]], t = va / (va - vb);
        x += (a & 1) + ((b & 1) - (a & 1)) * t; y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++;
      }
      cell.set(q, pos.length / 3); pos.push(min.x + (i + x / n) * step, min.y + (j + y / n) * step, min.z + (k + z / n) * step);
    }
    if (!(k & 3)) yield;
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => { const [A, B, C, D] = [cell.get(a)!, cell.get(b)!, cell.get(c)!, cell.get(d)!]; if (flip) index.push(A, C, B, A, D, C); else index.push(A, B, C, A, C, D); };
  let turn = 0;
  for (const q of cell.keys()) {
    const inside = grid[q] < 0;
    if (inside !== grid[q + 1] < 0) quad(q, q - nx, q - nx - plane, q - plane, !inside);
    if (inside !== grid[q + nx] < 0) quad(q, q - plane, q - plane - 1, q - 1, !inside);
    if (inside !== grid[q + plane] < 0) quad(q, q - 1, q - 1 - nx, q - nx, !inside);
    if (!(++turn & 1023)) yield;
  }
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); yield;
  geometry.setIndex(index); yield* smoothNormals(geometry); yield;
  return {
    geometry, sample(x, y, z) {
      const u = (x - min.x) / step, v = (y - min.y) / step, w = (z - min.z) / step, i = Math.floor(u), j = Math.floor(v), k = Math.floor(w), a = u - i, b = v - j, c = w - k, q = k * plane + j * nx + i;
      if (i < 0 || j < 0 || k < 0 || i >= nx - 1 || j >= ny - 1 || k >= nz - 1) return FAR_GAP;
      const l = (p: number) => (grid[p] * (1 - a) + grid[p + 1] * a) * (1 - b) + (grid[p + nx] * (1 - a) + grid[p + nx + 1] * a) * b;
      return l(q) * (1 - c) + l(q + plane) * c;
    },
  };
}
function fillRows(local: Float32Array, s: Shape, R: number[], k: number, from: number, plane: number, nx: number, min: THREE.Vector3, step: number) {
  for (let j = from; j <= R[3] && j < from + 20; j++) for (let i = R[0], q = k * plane + j * nx + i; i <= R[1]; i++, q++) local[q] = joined(local[q], s.dist(min.x + i * step, min.y + j * step, min.z + k * step), s.blend);
}

/** Normais por vértice, como `computeVertexNormals`, em fatias. */
function* smoothNormals(geometry: THREE.BufferGeometry): Work<void> {
  const p = geometry.getAttribute('position').array, n = new Float32Array(p.length), tri = geometry.index!.array;
  for (let t = 0; t < tri.length; t += 3) {
    if (!(t % 12288)) yield;
    const a = tri[t] * 3, b = tri[t + 1] * 3, c = tri[t + 2] * 3, cx = p[c] - p[b], cy = p[c + 1] - p[b + 1], cz = p[c + 2] - p[b + 2], ax = p[a] - p[b], ay = p[a + 1] - p[b + 1], az = p[a + 2] - p[b + 2];
    const x = cy * az - cz * ay, y = cz * ax - cx * az, z = cx * ay - cy * ax;
    n[a] += x; n[a + 1] += y; n[a + 2] += z; n[b] += x; n[b + 1] += y; n[b + 2] += z; n[c] += x; n[c + 1] += y; n[c + 2] += z;
  }
  yield;
  for (let i = 0; i < n.length; i += 3) { const f = 1 / (Math.sqrt(n[i] * n[i] + n[i + 1] * n[i + 1] + n[i + 2] * n[i + 2]) || 1); n[i] *= f; n[i + 1] *= f; n[i + 2] *= f; }
  geometry.setAttribute('normal', new THREE.BufferAttribute(n, 3));
}

function* nailMesh(groups: Group[], nail: Nail): Work<{ geometry: THREE.BufferGeometry; rim: THREE.Vector3[] }> {
  const only = groups.filter(g => g.name === nail.finger), eye = new THREE.Vector3(0, EYE, 0);
  const pos: number[] = [], param: number[] = [], index: number[] = [], N = 26, rim: THREE.Vector3[] = [];
  const mid = new THREE.Vector3();
  const spot = (u: number, v: number) => {
    if (nail.back) { // não se vê da câmera de referência
      const { centre, along, out, half } = nail.back, from = centre.clone().addScaledVector(along, u * half[0]).addScaledVector(new THREE.Vector3().crossVectors(along, out), v * half[1]).addScaledVector(out, 3);
      return trace(only, from, out.clone().negate(), 0, 6) ?? from;
    }
    const c = nail.corners, s = (u + 1) / 2, t = (v + 1) / 2;
    const x = (c[0][0] * (1 - s) + c[1][0] * s) * (1 - t) + (c[3][0] * (1 - s) + c[2][0] * s) * t;
    const y = (c[0][1] * (1 - s) + c[1][1] * s) * (1 - t) + (c[3][1] * (1 - s) + c[2][1] * s) * t;
    const hit = trace(only, eye, rayAt(x, y), 14, 34);
    return hit ?? at(x, y, 20);
  };
  const e = nail.round;
  const shape = (u: number, v: number) => { // quadrado → superelipse; base mais arredondada que a borda livre
    const n = u < 0 ? 2.3 : e, l = Math.max(Math.abs(u), Math.abs(v)) / ((Math.abs(u) ** n + Math.abs(v) ** n) ** (1 / n) || 1);
    return [u * l, v * l];
  };
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    if (!(i & 7)) yield;
    const [u, v] = shape(i / N * 2 - 1, j / N * 2 - 1), p = spot(u, v);
    pos.push(p.x, p.y, p.z); param.push(u, v); mid.add(p);
  }
  mid.divideScalar(pos.length / 3);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; index.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2); }
  // Lâmina um pouco mais plana que o dedo, levantada na borda livre.
  const normal = eye.clone().sub(mid).normalize(), g = new THREE.Vector3();
  const grad = (p: THREE.Vector3) => { const h = .02, d = (x: number, y: number, z: number) => groupDistance(only[0], p.x + x, p.y + y, p.z + z); return g.set(d(h, 0, 0) - d(-h, 0, 0), d(0, h, 0) - d(0, -h, 0), d(0, 0, h) - d(0, 0, -h)).normalize(); };
  normal.copy(grad(mid));
  for (let q = 0; q < pos.length / 3; q++) {
    const p = new THREE.Vector3(pos[q * 3], pos[q * 3 + 1], pos[q * 3 + 2]), u = param[q * 2], v = param[q * 2 + 1], edge = Math.max(Math.abs(u), Math.abs(v));
    const n = grad(p).clone();
    p.addScaledVector(n, .014 + .030 * (1 - edge ** 3) + .022 * smooth(.45, 1, u));
    if (edge > .985) p.addScaledVector(n, -.016);
    pos[q * 3] = p.x; pos[q * 3 + 1] = p.y; pos[q * 3 + 2] = p.z;
  }
  const M = 40;
  for (let i = 0; i < M; i++) { const a = i / M * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), m = Math.max(Math.abs(c), Math.abs(s)); const [u, v] = shape(c / m, s / m); rim.push(spot(u, v)); if (!(i & 7)) yield; }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('nailUV', new THREE.Float32BufferAttribute(param, 2));
  geometry.setIndex(index); geometry.computeVertexNormals();
  // garante a face voltada para fora
  const n0 = new THREE.Vector3().fromBufferAttribute(geometry.getAttribute('normal'), Math.floor((N + 1) ** 2 / 2));
  if (n0.dot(normal) < 0) { for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]]; geometry.setIndex(index); geometry.computeVertexNormals(); }
  return { geometry, rim };
}

/** Constrói a malha, as unhas e a cópia grossa da sombra de uma pegada. */
function* sculpt(model: Model, step: number) {
  const { groups } = model, eye = new THREE.Vector3(0, EYE, 0);
  const { geometry, sample } = yield* surface(groups, step);
  const position = geometry.getAttribute('position') as THREE.BufferAttribute, normal = geometry.getAttribute('normal') as THREE.BufferAttribute, count = position.count;
  const nails: (Nail & { geometry: THREE.BufferGeometry; rim: THREE.Vector3[] })[] = []; for (const n of model.nails) nails.push({ ...n, ...yield* nailMesh(groups, n) });
  // Vincos: polilinhas 3D
  type Seg = { a: THREE.Vector3; b: THREE.Vector3; width: number; depth: number; dark: number; fade: [number, number] };
  const segments: Seg[] = [];
  for (const c of model.creases) {
    yield;
    const set = c.on ? groups.filter(g => g.name === c.on) : groups;
    const pts: THREE.Vector3[] = [], knots = c.path?.points ?? c.line.map(([x, y]) => new THREE.Vector3(x, y, 0)), curve = new THREE.CatmullRomCurve3(knots), inward = c.path?.out.clone().negate();
    for (const q of curve.getPoints(knots.length * 4)) { const hit = inward ? trace(set, q.addScaledVector(inward, -4.5), inward, 0, 8) : trace(set, eye, rayAt(q.x, q.y), 10, 40); if (hit) pts.push(hit); yield; }
    for (let i = 1; i < pts.length; i++) { const t = (i - .5) / pts.length, f = Math.min(1, Math.min(t, 1 - t) * 5 + .15); if (pts[i].distanceTo(pts[i - 1]) < 1.2) segments.push({ a: pts[i - 1], b: pts[i], width: c.width, depth: c.depth * f, dark: c.dark * f, fade: [0, 1] }); }
  }
  for (const n of nails) for (let i = 0; i < n.rim.length; i++) segments.push({ a: n.rim[i], b: n.rim[(i + 1) % n.rim.length], width: .062, depth: .05, dark: n.soft ? .16 : .34, fade: [0, 1] });
  const bounds = groups.map(g => g.shapes.reduce((b, s) => b.union(new THREE.Box3(s.min, s.max)), new THREE.Box3())); // grupo além de .62 cm não marca contato
  // os riscos em lotes com caixa, para não testar todos em cada vértice
  const lines = Array.from({ length: Math.ceil(segments.length / 12) }, (_, i) => { const list = segments.slice(i * 12, i * 12 + 12), box = new THREE.Box3(); for (const s of list) box.expandByPoint(s.a); return { list, box: box.expandByScalar(Math.max(...list.map(s => s.width)) * 3 + .7) }; });
  const ao = new Float32Array(count), groove = new Float32Array(count), tint = new Float32Array(count * 3), p = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Vector3(), ab = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    if (!(i & 31)) yield;
    p.fromBufferAttribute(position, i); n.fromBufferAttribute(normal, i);
    const d0 = distance(groups, p); p.addScaledVector(n, -d0);
    let shade = 1;
    for (const [d, w] of OCCLUSION) {
      q.copy(p).addScaledVector(n, d);
      const near = Math.min(d, Math.max(0, sample(q.x, q.y, q.z)), Math.max(0, q.y) + .15);
      shade *= 1 - w * (1 - near / d);
    }
    ao[i] = shade;
    let sink = 0, dark = 0;
    { // encontro entre dedos e palma: linha escura de contato
      let first = FAR_GAP, second = FAR_GAP;
      for (let j = 0; j < groups.length; j++) { if (bounds[j].distanceToPoint(p) > .62) continue; const d = groupDistance(groups[j], p.x, p.y, p.z); if (d < first) { second = first; first = d; } else if (d < second) second = d; }
      dark = .97 * smooth(.62, .05, second) * model.seam(p);
    }
    for (const { box, list } of lines) if (box.containsPoint(p)) for (const s of list) {
      const reach = s.width * 3;
      if (Math.abs(p.x - s.a.x) > reach + .5 || Math.abs(p.y - s.a.y) > reach + .5 || Math.abs(p.z - s.a.z) > reach + .7) continue;
      ab.copy(s.b).sub(s.a); q.copy(p).sub(s.a);
      const t = Math.max(0, Math.min(1, q.dot(ab) / ab.lengthSq())), l = q.addScaledVector(ab, -t).length() / s.width, g = Math.exp(-l * l);
      sink = Math.max(sink, s.depth * g); dark = Math.max(dark, s.dark * g);
    }
    p.addScaledVector(n, -sink); groove[i] = dark; position.setXYZ(i, p.x, p.y, p.z);
    const view = project(p), front = smooth(-.1, .35, n.dot(q.copy(eye).sub(p).normalize()));
    let r = 1, g = 1, b = 1;
    for (const [x, y, rad, c, k, z] of model.flush) { const w = k * (z === undefined ? front * Math.exp(-((view.x - x) ** 2 + (view.y - y) ** 2) / (rad * rad)) : Math.exp(-((p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2) / (rad * rad))); r *= 1 + (c[0] - 1) * w; g *= 1 + (c[1] - 1) * w; b *= 1 + (c[2] - 1) * w; }
    // concha escura entre as pontas dos dedos e a palma
    const hollow = !model.closed ? 0 : smooth(19.6, 20.6, view.depth) * Math.exp(-(((view.x - 812) / 44) ** 4 + ((view.y - 690) / 78) ** 4));
    r *= 1 - .74 * hollow; g *= 1 - .86 * hollow; b *= 1 - .90 * hollow;
    tint.set([r, g, b], i * 3);
  }
  yield* smoothNormals(geometry); yield;
  geometry.setAttribute('skinAO', new THREE.BufferAttribute(ao, 1));
  geometry.setAttribute('groove', new THREE.BufferAttribute(groove, 1));
  geometry.setAttribute('tint', new THREE.BufferAttribute(tint, 3));
  const { geometry: rough } = yield* surface(groups, .34); yield* weights(rough, model); yield* correct(rough, model);
  yield* weights(geometry, model); yield* correct(geometry, model, rough);
  for (const nail of nails) { yield* weights(nail.geometry, model, nail.bone); if (nail.seat) yield* seat(nail.geometry, model, nail.seat, nail.bone); }
  geometry.computeBoundingBox();
  return { geometry, nails, rough };
}

type Vec = [number, number, number];
const V = (v: Vec) => new THREE.Vector3(...v);
/** Posição e giro de um osso em relação ao osso de que ele sai. */
type Turn = { at: THREE.Vector3; turn: THREE.Quaternion };
/** Uma pegada: anatomia no repouso, ossos e as duas poses do teco (fim da carga e fim do estalo). */
type Model = {
  groups: Group[]; nails: Nail[]; creases: Crease[]; flush: Flush[]; closed: boolean;
  /** O osso 0 é a mão. `at` é a junta no repouso; `rest` e `poses` são relativos ao osso de origem. */
  bones: { parent: number; at: THREE.Vector3 }[]; rest: Turn[]; poses: [Turn[], Turn[]];
  /** Região que se mexe e as formas que contam nela, no repouso e (`posed`) na fração `t` da pose `k`: é a superfície que a pele segue. */
  reach: THREE.Box3; near: Group[]; posed(bones: THREE.Matrix4[], k: number, t: number): Group[];
  /** Peso de cada osso num ponto da pele (até quatro diferentes de zero). */
  pull(p: THREE.Vector3): number[];
  /** Quanto a pele pode escorregar ali e quanto do desenho original da malha ela conserva. */
  slip(p: THREE.Vector3): [number, number];
  still(p: THREE.Vector3): boolean;
  /** Quanto do escuro de contato vale ali: 0 onde o dedo nasce da palma, que é pele contínua. */
  seam(p: THREE.Vector3): number;
  /** Positivo no dedo que se mexe, negativo no que fica parado. */
  side(p: THREE.Vector3): number;
};
/** Rotação mínima de `from` para `to`, com giro em torno do próprio eixo. */
const aim = (from: THREE.Vector3, to: THREE.Vector3, roll = 0) => { const t = to.clone().normalize(); return new THREE.Quaternion().setFromAxisAngle(t, roll).multiply(new THREE.Quaternion().setFromUnitVectors(from.clone().normalize(), t)); };
/** De juntas e giros no espaço da mão para o que cada osso precisa em relação ao de origem. */
const relative = (bones: Model['bones'], world: Turn[]): Turn[] => world.map(({ at, turn }, i) => { const from = world[bones[i].parent], back = from.turn.clone().invert(); return i ? { at: at.clone().sub(from.at).applyQuaternion(back), turn: back.multiply(turn) } : { at: at.clone(), turn: turn.clone() }; });
const resting = (bones: Model['bones']) => relative(bones, bones.map(b => ({ at: b.at, turn: new THREE.Quaternion() })));
/** Matriz de cada osso, do repouso para a fração `t` da pose. */
function matrices(model: Model, rig: Turn[], t: number) {
  const one = new THREE.Vector3(1, 1, 1), world: THREE.Matrix4[] = [];
  const make = (i: number): THREE.Matrix4 => world[i] ??= (i ? make(model.bones[i].parent) : new THREE.Matrix4()).clone().multiply(new THREE.Matrix4().compose(model.rest[i].at.clone().lerp(rig[i].at, t), new THREE.Quaternion().slerp(rig[i].turn, t), one));
  return model.bones.map((b, i) => make(i).clone().multiply(new THREE.Matrix4().makeTranslation(-b.at.x, -b.at.y, -b.at.z)));
}

/**
 * `reto`: mão quase fechada, burquinha na dobra do indicador e polegar atrás dela. O repouso é o que Vinicius aprovou.
 * Pose: junta da base, direção da falange, direção da ponta (cm, no espaço da mão), giro em torno do próprio eixo e recuo da base do polegar.
 */
type Pose = { base: Vec; reach: number; first: Vec; tip: Vec; roll: [number, number]; heel: Vec; index: Vec; pad: number; web: number };
const ARMED: Pose = { base: [4.60, 5.95, -18.85], reach: 3.12, first: [-2.90, .92, -.55], tip: [-.92, -1.45, .48], roll: [-.05, -.25], heel: [.12, .10, .35], index: [.38, 1.64, .63], pad: 1.06, web: 0 };
const SNAPPED: Pose = { base: [4.40, 5.60, -19.35], reach: 3.25, first: [-2.10, -.10, -2.05], tip: [-1.05, .12, -1.35], roll: [-.45, -1.05], heel: [-.05, 0, -.20], index: [.10, 1.75, -.30], pad: 1.16, web: 1 };
/** Pele entre o polegar e a palma: começa dentro da mão e só aparece quando o polegar abre. */
const WEB = [V([3.0, 4.6, -19.0]), V([2.2, 5.0, -20.5]), V([1.7, 2.9, -18.8]), V([1.35, 3.1, -20.4])];
/** Unha nas costas da ponta do polegar, deslocada `aside` cm para o lado. */
function thumbNail([root, mid, end]: THREE.Vector3[], bone: number, aside: number): Nail {
  const along = end.clone().sub(mid).normalize(), out = mid.clone().sub(root); out.addScaledVector(along, -out.dot(along)).normalize();
  return { finger: 'thumb', bone, soft: true, seat: 'thumb', corners: [], round: 3.2, back: { centre: end.clone().addScaledVector(along, -.12).addScaledVector(new THREE.Vector3().crossVectors(along, out), aside), along, out, half: [.54, .52] } };
}
function fist(): Model {
  const groups = handGroups(), by = Object.fromEntries(groups.map(g => [g.name, g])), { palm } = by;
  const J = THUMB.map(P), hook = P(FINGERS.index[2]), hookTip = P(FINGERS.index[3]).sub(hook), first = J[1].clone().sub(J[0]), last = J[2].clone().sub(J[1]);
  // 0 = mão, 1 = ponta do polegar, 2 = ponta do indicador, 3 = falange da base do polegar
  const bones = [{ parent: 0, at: new THREE.Vector3() }, { parent: 3, at: J[1] }, { parent: 0, at: hook }, { parent: 0, at: J[0] }];
  const poses = [ARMED, SNAPPED].map(p => relative(bones, [
    { at: new THREE.Vector3(), turn: new THREE.Quaternion() }, { at: V(p.base).add(V(p.first).setLength(p.reach)), turn: aim(last, V(p.tip), p.roll[1]) },
    { at: hook, turn: aim(hookTip, V(p.index)) }, { at: V(p.base), turn: aim(first, V(p.first), p.roll[0]) },
  ])) as [Turn[], Turn[]];
  const reach = new THREE.Box3(new THREE.Vector3(-3.6, 2.6, -25), new THREE.Vector3(6.6, 9, -15.5));
  const near = (g: Group): Group => ({ ...g, shapes: g.shapes.filter(s => reach.intersectsBox(new THREE.Box3(s.min.clone(), s.max.clone()).expandByScalar(s.blend))) }), middle = near(by.middle);
  const along = (p: THREE.Vector3, from: THREE.Vector3, axis: THREE.Vector3) => ((p.x - from.x) * axis.x + (p.y - from.y) * axis.y + (p.z - from.z) * axis.z) / axis.lengthSq(), to = (g: Group, p: THREE.Vector3) => groupDistance(g, p.x, p.y, p.z);
  const shifted = (s: Shape, by: THREE.Vector3): Shape => ({ ...s, min: s.min.clone().add(by), max: s.max.clone().add(by), dist: (x, y, z) => s.dist(x - by.x, y - by.y, z - by.z) });
  return {
    groups, nails: [...NAILS, thumbNail(J, 1, .2)], creases: CREASES, flush: FLUSH, closed: true, bones, rest: resting(bones), poses, reach, near: [near(palm), by.thumb, by.index, middle],
    posed(bones, k, t) {
      const pose = [ARMED, SNAPPED][k], heel = V(pose.heel).multiplyScalar(t), [from, end] = [0, 2].map(i => WEB[i].clone().lerp(WEB[i + 1], t * pose.web));
      const a = J[0].clone().applyMatrix4(bones[3]), b = J[1].clone().applyMatrix4(bones[1]), c = J[2].clone().applyMatrix4(bones[1]), inverse = bones[2].clone().invert(), q = new THREE.Vector3();
      const bent = (s: Shape): Shape => { const box = new THREE.Box3(s.min, s.max).applyMatrix4(bones[2]); return { ...s, min: box.min, max: box.max, dist: (x, y, z) => { q.set(x, y, z).applyMatrix4(inverse); return s.dist(q.x, q.y, q.z); } }; };
      return [
        near({ ...palm, shapes: [...palm.shapes.map((s, i) => i === 3 ? shifted(s, heel) : s), bone(from, end, .95, .9, 1.0)] }),
        { name: 'thumb', join: .5, shapes: [bone(a, b, R(THUMB[0]), R(THUMB[1]), .6), bone(b, c, R(THUMB[1]), R(THUMB[2]) * (1 + (pose.pad - 1) * t), .35)] },
        { ...by.index, shapes: by.index.shapes.map((s, i) => i > 1 ? bent(s) : s) }, middle,
      ];
    },
    pull(p) {
      const a = along(p, J[0], first), b = along(p, J[1], last), i1 = along(p, hook, hookTip); let tip = 0, thumb = 0, index = 0;
      if (a > 0) { // perto da raiz a pele da palma acompanha aos poucos; na ponta, só o próprio dedo
        const dt = to(by.thumb, p), dp = to(palm, p), others = Math.min(to(by.index, p), to(by.middle, p));
        const own = smooth(-(1.5 - 1.2 * smooth(-.6, .3, b)), .12, dp - dt) * smooth(0, .15, others - dt) * smooth(.0, .65, a), bend = smooth(-.45, .40, b);
        tip = own * bend; thumb = own * (1 - bend);
      }
      if (i1 > 0) index = smooth(.12, .60, i1) * smooth(-.02, .12, Math.min(to(by.middle, p), to(palm, p)) - to(by.index, p)) * (1 - tip - thumb);
      return [Math.max(0, 1 - tip - thumb - index), tip, index, thumb];
    },
    slip(p) {
      const dp = to(palm, p), dt = to(by.thumb, p), b = along(p, J[1], last), fold = p.y > hook.y ? (1 - smooth(.2, .8, Math.abs(to(by.index, p) - to(by.middle, p)))) * (1 - smooth(.5, .9, along(p, hook, hookTip))) : 0;
      return [Math.max(dt < dp ? Math.max(1 - smooth(-.1, .45, b), 1 - smooth(.25, .9, dp - dt)) : 1 - smooth(.5, 1.5, dt), fold), smooth(.15, .7, Math.abs(dp - dt))];
    },
    still: p => palm.shapes[3].dist(p.x, p.y, p.z) > .8,
    seam: () => 1, side: p => to(palm, p) - to(by.thumb, p),
  };
}

/**
 * Mão aberta, palma para cima e de lado, apoiada nas costas do mínimo e do anelar. Indicador, anelar e mínimo ficam esticados;
 * o médio dobra e segura a burquinha contra a unha do polegar: em `volta`, com a ponta; em `curva`, com o lado da unha e o polegar mais por baixo.
 * As medidas partem da burquinha, em cm: [para a ponta dos dedos, para o lado do polegar, para fora da palma]. É a mão que se ajeita em volta dela.
 */
const HEADING = V([-.12, 0, -.993]).normalize(), ROLL = THREE.MathUtils.degToRad(60);
const ACROSS = new THREE.Vector3().crossVectors(HEADING, V([0, 1, 0])).multiplyScalar(Math.sin(ROLL)).addScaledVector(V([0, 1, 0]), Math.cos(ROLL)), OUT = new THREE.Vector3().crossVectors(ACROSS, HEADING);
const place = ([f, u, n]: Vec) => gripCenter.clone().addScaledVector(HEADING, f).addScaledVector(ACROSS, u).addScaledVector(OUT, n);
/** Dedo: juntas a partir da base, com os comprimentos, a dobra acumulada (graus) e a abertura para o lado do polegar em cada falange. */
const curl = (from: Vec, lengths: Vec, bend: Vec, spread: Vec): Vec[] => { const list = [from]; lengths.forEach((l, i) => { const [b, s] = [bend[i], spread[i]].map(THREE.MathUtils.degToRad), p = list[i]; list.push([p[0] + l * Math.cos(b) * Math.cos(s), p[1] + l * Math.sin(s), p[2] + l * Math.sin(b) * Math.cos(s)]); }); return list; };
/** O mesmo dedo, sabendo onde a ponta tem de ficar. */
const reaching = (tip: Vec, lengths: Vec, bend: Vec, spread: Vec): Vec[] => { const end = curl([0, 0, 0], lengths, bend, spread)[3]; return curl([tip[0] - end[0], tip[1] - end[1], tip[2] - end[2]], lengths, bend, spread); };
type Open = { thumb: Vec[]; armed: Vec[]; snapped: Vec[]; middle: Vec[]; opened: [Vec, Vec]; index: Vec[]; ring: Vec[]; pinky: Vec[] };
const LONG: Vec = [3.9, 2.65, 1.8];
const OPEN: Record<'volta' | 'curva', Open> = {
  volta: {
    thumb: [[-4.35, 1.75, -1.55], [-1.58, 1.48, -.80], [-1.76, -.42, -.45]], armed: [[-5.15, 2.15, -1.20], [-2.60, 3.05, -.30], [-2.60, 1.30, .50]], snapped: [[-4.20, 1.55, -1.45], [-1.30, 1.30, -.70], [.60, .85, -.50]],
    middle: reaching([1.55, -.42, -.72], LONG, [6, 122, 168], [-2, -3, -4]), opened: [[8, 28, 40], [-1, -1, -1]],
    index: curl([.40, 2.45, -3.15], [3.6, 2.3, 1.6], [16, 38, 50], [6, 2, -2]), ring: curl([.30, -1.80, -3.40], [3.7, 2.5, 1.7], [5, 10, 14], [-14, -16, -16]), pinky: curl([-.55, -3.45, -2.25], [2.9, 1.8, 1.5], [6, 14, 20], [-20, -20, -18]),
  },
  curva: {
    thumb: [[-4.35, 1.45, -1.65], [-1.76, .93, -.80], [-1.62, -1.02, -.42]], armed: [[-5.15, 1.90, -1.30], [-2.65, 2.70, -.40], [-2.60, .92, .35]], snapped: [[-4.20, 1.30, -1.55], [-1.30, 1.00, -.80], [.60, .55, -.60]],
    middle: reaching([1.40, -.20, -1.05], LONG, [4, 124, 178], [-1, -4, -9]), opened: [[8, 26, 38], [-1, -1, -1]],
    index: curl([.40, 2.45, -3.15], [3.6, 2.3, 1.6], [8, 14, 20], [3, 3, 2]), ring: curl([.30, -1.80, -3.40], [3.7, 2.5, 1.7], [4, 8, 10], [-5, -6, -6]), pinky: curl([-.55, -3.45, -2.25], [2.9, 1.8, 1.5], [5, 9, 12], [-10, -9, -8]),
  },
};
const GIRTH = { thumb: [1.40, 1.10, .82], index: [1.20, 1.04, .94, .82], middle: [1.24, 1.08, .97, .86], ring: [1.12, 1.03, .94, .83], pinky: [1.02, .90, .82, .73] };
function openHand(grip: 'volta' | 'curva'): Model {
  const o = OPEN[grip], list = (a: Vec[]) => a.map(place), T = list(o.thumb), M = list(o.middle), I = list(o.index), G = list(o.ring), K = list(o.pinky), old = handGroups()[0].shapes;
  const chain = (name: string, j: THREE.Vector3[], r: number[]): Group => ({ name, join: .3, shapes: [...j.slice(1).map((b, i) => bone(j[i], b, r[i], r[i + 1], .32)), blob(j[2].clone().lerp(j[3], .72), [r[3] * 1.04, r[3] * 1.04, r[3] * 1.04], .3)] });
  const thumbOf = (j: THREE.Vector3[], pad = 1): Group => ({ name: 'thumb', join: .55, shapes: [bone(j[0], j[1], GIRTH.thumb[0], GIRTH.thumb[1], .6), bone(j[1], j[2], GIRTH.thumb[1], GIRTH.thumb[2] * pad, .35)] });
  const still = [
    old[0], old[1], old[14], old[15], old[16], // antebraço e tendões são os de `reto`: entra no quadro do mesmo jeito
    bone(place([-8.2, 1.7, -2.65]), place([-5.2, 1.5, -2.85]), 2.55, 1.75, 1.3), bone(place([-8.0, .6, -2.6]), place([-4.8, -.9, -2.6]), 2.2, 1.6, 1.3), // carpo
    bone(place([-6.3, 2.0, -2.9]), I[0], 1.7, 1.22, 1.1), bone(place([-6.2, 1.0, -3.3]), M[0], 1.65, 1.18, .9), bone(place([-6.2, .1, -3.3]), G[0], 1.65, 1.12, .9), bone(place([-6.2, -.8, -2.7]), K[0], 1.65, 1.02, 1.1),
    blob(place([-3.9, -2.35, -2.15]), [2.7, 1.35, 1.35], .9, HEADING, ACROSS), // hipotenar
  ];
  const palmOf = (root: THREE.Vector3): Group => { const by = root.clone().sub(T[0]).multiplyScalar(.45); return { name: 'palm', join: .3, shapes: [
    ...still, bone(place([-7.4, 2.2, -2.3]), root, 2.2, 1.5, 1.1), blob(place([-4.9, .75, -2.05]).add(by), [2.3, 1.55, 1.35], .9, HEADING, ACROSS), // tenar
    bone(root.clone().lerp(I[0], .30).addScaledVector(OUT, -.5), I[0].clone().addScaledVector(HEADING, -1), .9, .95, .9), // pele entre o polegar e o indicador
  ] }; };
  const palm = palmOf(T[0]), index = chain('index', I, GIRTH.index), ring = chain('ring', G, GIRTH.ring), pinky = chain('pinky', K, GIRTH.pinky), middle = chain('middle', M, GIRTH.middle), thumb = thumbOf(T);
  // 0 = mão, 1 = ponta do polegar, 2 = falange da base do polegar, 3 a 5 = falanges do médio
  const bones = [{ parent: 0, at: new THREE.Vector3() }, { parent: 2, at: T[1] }, { parent: 0, at: T[0] }, { parent: 0, at: M[0] }, { parent: 3, at: M[1] }, { parent: 4, at: M[2] }];
  const turn = (from: THREE.Vector3[], to: THREE.Vector3[], i: number): Turn => ({ at: to[i], turn: aim(from[i + 1].clone().sub(from[i]), to[i + 1].clone().sub(to[i])) });
  const opened = list(curl(o.middle[0], LONG, ...o.opened)), poses = [o.armed, o.snapped].map((p, k) => { const t = list(p), m = k ? opened : M; return relative(bones, [{ at: new THREE.Vector3(), turn: new THREE.Quaternion() }, turn(T, t, 1), turn(T, t, 0), turn(M, m, 0), turn(M, m, 1), turn(M, m, 2)]); }) as [Turn[], Turn[]];
  const to = (g: Group, p: THREE.Vector3) => groupDistance(g, p.x, p.y, p.z), q = new THREE.Vector3(), ab = new THREE.Vector3();
  const along = (p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3) => { ab.copy(b).sub(a); return q.copy(p).sub(a).dot(ab) / ab.lengthSq(); };
  const seg = (p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3) => { const t = Math.max(0, Math.min(1, along(p, a, b))); return q.addScaledVector(ab, -t).length(); };
  const fixed = (p: THREE.Vector3) => Math.min(to(palm, p), to(index, p), to(ring, p)), moving = (p: THREE.Vector3) => Math.min(to(thumb, p), to(middle, p));
  const reach = new THREE.Box3().setFromPoints([...T, ...M]).expandByScalar(2.4);
  return {
    groups: [palm, thumb, index, middle, ring, pinky], closed: false, bones, rest: resting(bones), poses, near: [palm, thumb, index, middle, ring], reach,
    posed(bones, k, t) {
      const j = (list: THREE.Vector3[], i: number, b: number) => list[i].clone().applyMatrix4(bones[b]);
      return [palmOf(j(T, 0, 2)), thumbOf([j(T, 0, 2), j(T, 1, 1), j(T, 2, 1)], 1 + (k ? .12 : .05) * t), index, chain('middle', [j(M, 0, 3), j(M, 1, 4), j(M, 2, 5), j(M, 3, 5)], GIRTH.middle), ring];
    },
    pull(p) {
      const df = fixed(p), dt = to(thumb, p), dm = to(middle, p), a = along(p, T[0], T[1]), bend = smooth(-.4, .4, seg(p, T[0], T[1]) - seg(p, T[1], T[2]));
      const t = smooth(-(1.4 - 1.1 * smooth(.3, 1, a + bend) - .15 * bend), .12, df - dt) * smooth(-.1, .15, dm - dt) * Math.max(bend, smooth(0, .6, a));
      const [x, y, z] = [0, 1, 2].map(i => seg(p, M[i], M[i + 1])), far = smooth(-.4, .4, x - Math.min(y, z)), end = far * smooth(-.35, .35, y - z), m = Math.max(far * smooth(-.1, .15, df - dm), smooth(-.35, .15, df - dm) * smooth(-.05, .35, along(p, M[0], M[1]))) * smooth(-.1, .15, dt - dm) * (1 - t);
      return [Math.max(0, 1 - t - m), t * bend, t * (1 - bend), m * (1 - far), m * (far - end), m * end];
    },
    slip(p) {
      const df = fixed(p), dm = moving(p), joint = Math.min(p.distanceTo(T[1]), p.distanceTo(M[1]), p.distanceTo(M[2]));
      return [dm < df ? Math.max(1 - smooth(.25, .9, df - dm), .7 * (1 - smooth(1.1, 1.8, joint))) : 1 - smooth(.5, 1.4, dm), smooth(.15, .7, Math.abs(df - dm))];
    },
    still: p => p.distanceTo(T[0]) > 3.4, seam: p => smooth(1.3, 2.3, Math.min(...[I, G, K, M, T].map(j => p.distanceTo(j[0]) / (j === T ? 1.3 : 1)))), side: p => fixed(p) - moving(p),
    nails: [thumbNail(T, 1, 0), middleNail(M)], ...markings(o),
  };
}
/** Unha do médio, nas costas da última falange. */
function middleNail(M: THREE.Vector3[]): Nail {
  const along = M[3].clone().sub(M[2]).normalize(), out = M[2].clone().sub(M[1]); out.addScaledVector(along, -out.dot(along)).normalize();
  return { finger: 'middle', bone: 5, corners: [], round: 3.2, back: { centre: M[3].clone().addScaledVector(along, -.02), along, out, half: [.58, .55] } };
}
/** Pregas das juntas, linhas da palma e pontas mais coradas da mão aberta. */
function markings(o: Open): { creases: Crease[]; flush: Flush[] } {
  const creases: Crease[] = [], flush: Flush[] = [], blush = (p: Vec, r: number, k: number, c: Vec = [1.10, .76, .66]) => { const { x, y, z } = place(p); flush.push([x, y, r, c, k, z]); };
  const line = (on: string, points: THREE.Vector3[], width: number, depth: number, dark: number) => creases.push({ on, line: [], path: { points, out: OUT }, width, depth, dark });
  for (const [on, j] of [['index', o.index], ['ring', o.ring], ['pinky', o.pinky]] as const) {
    for (const i of [0, 1, 2]) {
      const a = place(j[i]), dir = place(j[i + 1]).sub(a).normalize(), side = new THREE.Vector3().crossVectors(OUT, dir).normalize(), centre = i ? a : a.addScaledVector(dir, 1.45);
      for (const off of i === 2 ? [0] : [-.10, .11]) line(on, [-.95, -.5, 0, .5, .95].map(u => centre.clone().addScaledVector(side, u * .85).addScaledVector(dir, off - .10 * u * u)), .09, .045, .42);
    }
    blush(j[3], 1.2, .7);
  }
  blush(o.middle[3], 1.2, .6); blush(o.thumb[2], 1.2, .6, [1.08, .80, .70]); blush([-3.4, -2.6, -.9], 1.9, .5, [1.05, .86, .82]); blush([-.4, -1.0, -2.0], 1.6, .5, [1.05, .86, .82]);
  const palm = (points: Vec[], width: number, depth: number, dark: number) => line('palm', points.map(place), width, depth, dark);
  palm([[-.9, 2.2, -1.9], [-1.6, .9, -1.9], [-2.8, -.2, -1.8], [-4.4, -.8, -1.6], [-6.0, -.7, -1.5]], .17, .11, .62); // em volta do tenar
  palm([[-1.1, 1.9, -1.9], [-1.4, .2, -2.0], [-2.2, -1.6, -1.9], [-3.2, -2.8, -1.5]], .14, .08, .50); palm([[-.2, .9, -2.0], [-.4, -.8, -2.0], [-1.0, -2.4, -1.8], [-1.7, -3.7, -1.4]], .14, .08, .50);
  return { creases, flush };
}

function* weights(geometry: THREE.BufferGeometry, model: Model, fixed?: number): Work<void> {
  const pos = geometry.getAttribute('position'), index = new Uint16Array(pos.count * 4), weight = new Float32Array(pos.count * 4), p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i); weight[i * 4] = 1; if (fixed === undefined && !(i & 63)) yield;
    if (fixed !== undefined) index[i * 4] = fixed;
    else if (model.reach.containsPoint(p)) {
      const w = model.pull(p); let slot = 1; weight[i * 4] = w[0];
      for (let b = 1; b < w.length; b++) { if (w.length < 5) slot = b; if (w.length < 5 || (w[b] > 0 && slot < 4)) { index[i * 4 + slot] = b; weight[i * 4 + slot++] = w[b]; } }
    }
  }
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4)); geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
}

/** Mesmo campo de `distance`, sem avaliar as formas longe demais para influir. */
function field(set: Group[], v: THREE.Vector3) {
  let d = FAR_GAP; const { x, y, z } = v;
  for (const g of set) {
    let e = FAR_GAP;
    for (const s of g.shapes) {
      const u = Math.max(s.min.x - x, x - s.max.x, 0), h = Math.max(s.min.y - y, y - s.max.y, 0), w = Math.max(s.min.z - z, z - s.max.z, 0), reach = Math.min(e, d + g.join) + s.blend;
      if (reach > 0 && u * u + h * h + w * w > reach * reach) continue;
      e = joined(e, s.dist(x, y, z), s.blend);
    }
    d = joined(d, e, g.join);
  }
  return d;
}
/**
 * Correção de volume: osso sozinho afina e rasga a pele na raiz do polegar. O movimento até cada pose final é ensaiado em passos;
 * em cada um, a pele é levada à superfície anatômica daquele instante e a malha se acomoda, com a dobra escorregando para a raiz.
 * O ensaio inteiro é feito só na malha grossa da sombra; a da pele parte dele e faz o acabamento.
 * A diferença fica guardada como alvo de deformação; na pele, também a oclusão e o escuro da dobra.
 */
function* correct(geometry: THREE.BufferGeometry, model: Model, guide?: THREE.BufferGeometry): Work<void> {
  yield; const pos = geometry.getAttribute('position') as THREE.BufferAttribute, nor = geometry.getAttribute('normal') as THREE.BufferAttribute, w = geometry.getAttribute('skinWeight'), which = geometry.getAttribute('skinIndex'), n = pos.count, tri = geometry.index!.array;
  const positions: THREE.BufferAttribute[] = [], normals: THREE.BufferAttribute[] = [], flex = new Float32Array(n * 4), steps = guide ? 1 : STEPS;
  const p = new THREE.Vector3(), q = new THREE.Vector3(), g = new THREE.Vector3(), skin = new THREE.Matrix4(), inverse = new THREE.Matrix4();
  const base = model.near;
  // participam só os vértices ao alcance; `free` diz quanto cada um pode escorregar sobre a superfície
  const active: number[] = [], rest = new Float32Array(n), free = new Float32Array(n), away = new Float32Array(n * 3), keep = new Float32Array(n), touched = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    p.fromBufferAttribute(pos, i); if (!(i & 63)) yield; if (!model.reach.containsPoint(p)) continue;
    const d = field(base, p); if (Math.abs(d) > .16) continue; // é de outro dedo
    const [slide, form] = model.slip(p); free[i] = slide;
    if (w.getX(i) > .999 && !slide && model.still(p)) continue; // nada se move aqui
    keep[i] = form; rest[i] = d; active.push(i); touched[i] = 1; nor.array.slice(i * 3, i * 3 + 3).forEach((c, j) => { away[i * 3 + j] = c; });
  }
  const local: number[] = []; for (let t = 0; t < tri.length; t += 3) { if (!(t % 12288)) yield; if (free[tri[t]] || free[tri[t + 1]] || free[tri[t + 2]]) local.push(tri[t], tri[t + 1], tri[t + 2]); }
  const sliding = active.filter(i => free[i]), sum = new Float32Array(n * 3), count = new Uint8Array(n), own = new Float32Array(n * 3), turnedOwn = new Float32Array(n * 3);
  const mean = (from: ArrayLike<number>) => {
    sum.fill(0); count.fill(0);
    for (let t = 0; t < local.length; t += 3) for (let j = 0; j < 3; j++) { const a = local[t + j] * 3, b = local[t + (j + 1) % 3] * 3; sum[a] += from[b]; sum[a + 1] += from[b + 1]; sum[a + 2] += from[b + 2]; count[a / 3]++; }
  };
  yield; mean(pos.array); yield; for (const i of sliding) for (let c = i * 3; c < i * 3 + 3; c++) own[c] = (sum[c] / count[i] - pos.array[c]) * keep[i]; // forma original da malha em volta de cada vértice
  const seen: number[][] = [], hint = guide && (yield* follow(guide, geometry, active, model));
  for (const [k, rig] of model.poses.entries()) {
    const moved = new Float32Array(pos.array); if (hint) for (const i of active) hint(i, guide!.morphAttributes.position![k].array, 3, moved);
    let world: THREE.Matrix4[] = [], target = base;
    const blend = (i: number) => { const e = skin.elements.fill(0); for (let b = 0; b < 4; b++) { const f = w.getComponent(i, b); if (f) { const m = world[which.getComponent(i, b)].elements; for (let j = 0; j < 16; j++) e[j] += m[j] * f; } } return skin; };
    const settle = (i: number, times: number) => {
      p.fromArray(moved, i * 3); g.fromArray(away, i * 3);
      for (let t = 0; t < times; t++) {
        const d = field(target, p), e = d - rest[i], h = .015; if (Math.abs(e) < .004) break;
        if (t === 0 && Math.abs(e) > .02) { g.set(field(target, q.set(p.x + h, p.y, p.z)) - d, field(target, q.set(p.x, p.y + h, p.z)) - d, field(target, q.set(p.x, p.y, p.z + h)) - d).normalize(); g.toArray(away, i * 3); }
        p.addScaledVector(g, -Math.max(-.4, Math.min(.4, e)));
      }
      p.toArray(moved, i * 3);
    };
    for (let step = 1; step <= steps; step++) {
      for (const i of active) if (w.getX(i) < 1 && step > 1) p.fromArray(moved, i * 3).applyMatrix4(inverse.copy(blend(i)).invert()).toArray(moved, i * 3);
      world = matrices(model, rig, step / steps); target = model.posed(world, k, step / steps);
      let turn = 0; for (const i of active) {
        if (!(++turn & 31)) yield;
        if (w.getX(i) < 1) p.fromArray(moved, i * 3).applyMatrix4(blend(i)).toArray(moved, i * 3);
        settle(i, 2); if (free[i]) { p.fromArray(own, i * 3); if (w.getX(i) < 1) { const l = p.length(); p.transformDirection(blend(i)).multiplyScalar(l); } p.toArray(turnedOwn, i * 3); }
      }
      for (let round = 1; round <= (guide ? POLISH : ROUNDS); round++) {
        mean(moved); yield;
        for (const i of sliding) if (count[i]) for (let c = i * 3; c < i * 3 + 3; c++) moved[c] += (sum[c] / count[i] - moved[c] - turnedOwn[c]) * free[i] * .6;
        if (round % (guide ? 12 : 8) === 0) for (const i of sliding) { settle(i, 2); if (!(++turn & 31)) yield; }
      }
    }
    let turn = 0; for (const i of active) { settle(i, 4); if (!(++turn & 31)) yield; }
    const posed = new THREE.BufferGeometry(); posed.setAttribute('position', new THREE.BufferAttribute(moved, 3)); posed.setIndex(geometry.index); yield* smoothNormals(posed); yield;
    const turned = posed.getAttribute('normal'), dp = new Float32Array(n * 3), dn = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) if (touched[i]) {
      if (!(++turn & 31)) yield;
      inverse.copy(blend(i)).invert(); p.fromArray(moved, i * 3).applyMatrix4(inverse).toArray(dp, i * 3); q.fromBufferAttribute(turned, i).transformDirection(inverse).toArray(dn, i * 3);
      for (let c = i * 3; c < i * 3 + 3; c++) { dp[c] -= pos.array[c]; dn[c] -= nor.array[c]; }
      if (guide) continue;
      const near = Math.min(1, 4 * Math.max(free[i], 1 - w.getX(i))); if (!near) continue;
      const look = (set: Group[], seam: number) => {
        let light = 1, first = FAR_GAP, second = FAR_GAP;
        for (const [d, f] of OCCLUSION) light *= 1 - f * (1 - Math.min(d, Math.max(0, field(set, q.copy(p).addScaledVector(g, d - rest[i])))) / d);
        for (const s of set) { const d = groupDistance(s, p.x, p.y, p.z); if (d < first) { second = first; first = d; } else if (d < second) second = d; }
        return [light, .97 * smooth(.62, .05, second) * seam];
      };
      p.fromBufferAttribute(pos, i); g.fromBufferAttribute(nor, i); const seam = model.seam(p), before = seen[i] ??= look(base, seam);
      p.fromArray(moved, i * 3); g.fromBufferAttribute(turned, i); look(target, seam).forEach((v, c) => { flex[i * 4 + k * 2 + c] = near * (v - before[c]); });
    }
    positions.push(new THREE.BufferAttribute(dp, 3)); normals.push(new THREE.BufferAttribute(dn, 3));
  }
  if (hint) for (const i of active) hint(i, guide!.getAttribute('flex').array, 4, flex);
  geometry.setAttribute('flex', new THREE.BufferAttribute(flex, 4));
  geometry.morphAttributes.position = positions; geometry.morphAttributes.normal = normals; geometry.morphTargetsRelative = true;
  // A caixa continua sendo a do repouso: a padrão somaria o maior desvio de qualquer vértice a todos. A mão nunca é descartada pela câmera.
  geometry.computeBoundingBox = () => { geometry.boundingBox = new THREE.Box3().setFromBufferAttribute(pos); };
}
/** Mantém assentada a unha de um dedo cuja polpa muda de grossura na pose. */
function* seat(geometry: THREE.BufferGeometry, model: Model, finger: string, bone: number): Work<void> {
  const pos = geometry.getAttribute('position'), nor = geometry.getAttribute('normal'), p = new THREE.Vector3(), q = new THREE.Vector3(), n = new THREE.Vector3(), of = (set: Group[]) => set.find(g => g.name === finger)!, before = of(model.near), shifts: THREE.BufferAttribute[] = [];
  for (const [k, rig] of model.poses.entries()) {
    const bones = matrices(model, rig, 1), after = of(model.posed(bones, k, 1)), d = new Float32Array(pos.count * 3); yield;
    for (let i = 0; i < pos.count; i++) { p.fromBufferAttribute(pos, i); q.copy(p).applyMatrix4(bones[bone]); n.fromBufferAttribute(nor, i).multiplyScalar(groupDistance(before, p.x, p.y, p.z) - groupDistance(after, q.x, q.y, q.z)).toArray(d, i * 3); }
    shifts.push(new THREE.BufferAttribute(d, 3));
  }
  geometry.morphAttributes.position = shifts; geometry.morphTargetsRelative = true;
}
const STEPS = 5, ROUNDS = 40, POLISH = 24;
/** Transporta os alvos da malha grossa para a fina: média dos vértices próximos, do mesmo lado da dobra e com a mesma orientação. */
function* follow(guide: THREE.BufferGeometry, fine: THREE.BufferGeometry, active: number[], model: Model): Work<(v: number, from: ArrayLike<number>, wide: number, out: Float32Array) => void> {
  const [gp, gn, fp, fn] = [guide.getAttribute('position'), guide.getAttribute('normal'), fine.getAttribute('position'), fine.getAttribute('normal')].map(a => a.array), size = .45, cells = new Map<number, number[]>();
  const at = new THREE.Vector3(), side = (a: ArrayLike<number>, i: number) => Math.max(-.5, Math.min(.5, model.side(at.fromArray(a, i))));
  const key = (x: number, y: number, z: number) => (Math.floor(x / size) + 50) * 40000 + (Math.floor(y / size) + 50) * 200 + Math.floor(z / size) + 100, sides = new Float32Array(gp.length / 3), p = new THREE.Vector3();
  for (let i = 0; i < gp.length; i += 3) if (model.reach.containsPoint(p.fromArray(gp, i))) {
    if (!(i & 127)) yield;
    const k = key(p.x, p.y, p.z), list = cells.get(k); if (list) list.push(i); else cells.set(k, [i]); sides[i / 3] = side(gp, i); }
  const links = new Map<number, [number, number][]>();
  for (const v of active) {
    if (!(v & 63)) yield;
    const i = v * 3, own = side(fp, i), found: [number, number][] = []; let total = 0;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) for (const j of cells.get(key(fp[i] + a * size, fp[i + 1] + b * size, fp[i + 2] + c * size)) ?? []) {
      const far = (gp[j] - fp[i]) ** 2 + (gp[j + 1] - fp[i + 1]) ** 2 + (gp[j + 2] - fp[i + 2]) ** 2, facing = Math.max(.05, gn[j] * fn[i] + gn[j + 1] * fn[i + 1] + gn[j + 2] * fn[i + 2]), f = Math.exp(-far * 14 - 12 * (sides[j / 3] - own) ** 2) * facing * facing;
      if (far < size * size) { found.push([j / 3, f]); total += f; }
    }
    links.set(v, found.map(([j, f]) => [j, f / total]));
  }
  return (v: number, from: ArrayLike<number>, wide: number, out: Float32Array) => { for (const [j, f] of links.get(v)!) for (let c = 0; c < wide; c++) out[v * wide + c] += from[j * wide + c] * f; };
}

type Built = { group: THREE.Group; model: Model; bones: THREE.Bone[]; skin: THREE.SkinnedMesh; caster: THREE.SkinnedMesh; nails: THREE.SkinnedMesh[] };
const STEP = new THREE.Vector3(), TURN = new THREE.Quaternion();

export class StreetHand {
  readonly root = new THREE.Group();
  /** Malha e unhas da pegada à mostra. As unhas do polegar, que em `reto` nascem escondidas, ficam em `thumbNail`. */
  skin!: THREE.SkinnedMesh;
  nails: THREE.SkinnedMesh[] = [];
  thumbNail!: THREE.SkinnedMesh;
  private readonly built: Partial<Record<Grip, Built>> = {};
  private readonly works: Partial<Record<Grip, Work<Built>>> = {};
  private wanted: Grip = 'reto';
  private shown?: Grip;
  /** Quanto de cada pose final está aplicado: [carga, estalo]. */
  private readonly flex = { value: new THREE.Vector2() };
  private readonly unseen = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  private readonly material: THREE.Material;
  private readonly nail: THREE.Material;
  private readonly step: number;
  constructor(material: THREE.Material, nail: THREE.Material, step = .14) {
    this.material = material; this.nail = nail; this.step = step;
    const compile = material.onBeforeCompile; // a dobra muda de lugar com o polegar: oclusão e sulco acompanham
    material.onBeforeCompile = (shader, renderer) => {
      compile.call(material, shader, renderer); shader.uniforms.flexed = this.flex;
      shader.vertexShader = 'attribute vec4 flex;uniform vec2 flexed;\n' + shader.vertexShader.replace('vAO=skinAO;vGroove=groove;', 'vAO=clamp(skinAO+dot(flex.xz,flexed),0.,1.);vGroove=clamp(groove+dot(flex.yw,flexed),0.,1.);');
    };
    this.prepare('reto', Infinity); this.pose(0, 0);
  }
  /** Pegada à mostra. */
  get grip() { return this.shown!; }
  set grip(grip: Grip) { this.hold(grip); }
  /** Pede uma pegada. A troca acontece no próximo `pose(0, 0)` com ela pronta; até lá continua a anterior. */
  hold(grip: Grip) { this.wanted = grip; }
  ready(grip: Grip) { return !!this.built[grip]; }
  /** Adianta a construção de uma pegada por cerca de `budget` ms e diz se ela já está pronta. Chamar depois de pronta não custa nada. */
  prepare(grip: Grip, budget = 8) {
    if (this.built[grip]) return true;
    const work = this.works[grip] ??= this.build(grip), end = performance.now() + budget;
    do { const next = work.next(); if (next.done) { this.built[grip] = next.value; delete this.works[grip]; return true; } } while (performance.now() < end);
    return false;
  }
  private *build(grip: Grip): Work<Built> {
    const model = grip === 'reto' ? fist() : openHand(grip), { geometry, rough, nails: plates } = yield* sculpt(model, this.step);
    const group = new THREE.Group(), bones = model.bones.map(() => new THREE.Bone()); model.bones.forEach((b, i) => { if (i) bones[b.parent].add(bones[i]); });
    bend(model, bones, 0, 0);
    const skin = new THREE.SkinnedMesh(geometry, this.material); skin.add(bones[0]); skin.updateMatrixWorld(true); skin.bind(new THREE.Skeleton(bones));
    // Quem faz a sombra é uma cópia com poucos triângulos, que não aparece na imagem: a sombra é refeita a cada quadro.
    const caster = new THREE.SkinnedMesh(rough, this.unseen); caster.bind(skin.skeleton, skin.bindMatrix); caster.castShadow = true;
    const nails = plates.map(n => { const mesh = new THREE.SkinnedMesh(n.geometry, this.nail); mesh.bind(skin.skeleton, skin.bindMatrix); return mesh; });
    for (const mesh of [skin, ...nails]) mesh.receiveShadow = true;
    for (const mesh of [skin, caster, ...nails]) { mesh.frustumCulled = false; group.add(mesh); }
    return { group, model, bones, skin, caster, nails };
  }
  private show(grip: Grip) {
    const b = this.built[grip]!; if (this.shown) this.root.remove(this.built[this.shown]!.group);
    this.root.add(b.group); this.shown = grip; this.skin = b.skin; this.nails = b.nails.filter((_, i) => !b.model.nails[i].seat); this.thumbNail = b.nails.find((_, i) => b.model.nails[i].seat)!;
  }
  /**
   * charge: o polegar arma, com a base recuando, a junta do meio subindo e a ponta dobrando para dentro da mão.
   * release: o polegar estala para a frente, esticado, por onde estava a burquinha, e o dedo que a segurava abre.
   */
  pose(charge: number, release: number) {
    if (!charge && !release && this.wanted !== this.shown && this.built[this.wanted]) this.show(this.wanted);
    const armed = charge * (1 - release), b = this.built[this.shown!]!; // se vierem juntos, o estalo desfaz a carga
    bend(b.model, b.bones, armed, release); this.flex.value.set(armed, release);
    for (const { morphTargetInfluences: m } of [b.skin, b.caster, this.thumbNail]) { m![0] = armed; m![1] = release; }
  }
}
function bend(model: Model, bones: THREE.Bone[], armed: number, release: number) {
  model.bones.forEach((_, i) => {
    const bone = bones[i], rest = model.rest[i].at; bone.position.copy(rest); bone.quaternion.identity();
    model.poses.forEach((rig, k) => { const f = k ? release : armed; bone.position.addScaledVector(STEP.copy(rig[i].at).sub(rest), f); bone.quaternion.multiply(TURN.identity().slerp(rig[i].turn, f)); });
  });
}
