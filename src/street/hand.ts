import * as THREE from 'three';
import { at, size } from './view.ts';
import { blob, distance, groupDistance, limb, trace, type Group, type Knot, type Shape } from './sdf.ts';

/** Burquinha na composição de referência: pixel x, pixel y e profundidade em cm. A mão se ajeita em volta dela. */
export const gripCenter = at(827, 577, 24.2);
export const shooterRadius = size(27.5, 24.2);
/** `reto`: na dobra do indicador, mão quase fechada. `volta` e `curva`: mão aberta, com o médio segurando a burquinha. */
export type Grip = 'reto' | 'volta' | 'curva';

type Vec = [number, number, number];
const V = (v: Vec) => new THREE.Vector3(...v), rad = THREE.MathUtils.degToRad;
/**
 * Esqueleto: uma mão direita só, para as três pegadas e as duas posturas. Em cm, a partir do centro do punho:
 * [para a ponta dos dedos, para o lado do polegar, para fora da palma]. As medidas seguem as proporções entre falanges de um adulto.
 */
type Finger = 'index' | 'middle' | 'ring' | 'pinky';
const FINGERS: Finger[] = ['index', 'middle', 'ring', 'pinky'];
const KNUCKLE: Record<Finger, Vec> = { index: [8.1, 2.6, .05], middle: [8.35, .45, -.15], ring: [7.8, -1.72, -.05], pinky: [6.95, -3.62, .38] };
const LENGTH: Record<Finger, Vec> = { index: [3.8, 2.3, 1.55], middle: [4.15, 2.65, 1.65], ring: [3.85, 2.45, 1.65], pinky: [3.0, 1.75, 1.4] };
/** Meia-largura em cada junta e na ponta. */
const GIRTH: Record<Finger, number[]> = { index: [1.20, 1.13, 1.01, .88], middle: [1.24, 1.16, 1.04, .91], ring: [1.17, 1.10, .98, .86], pinky: [1.05, .96, .86, .76] };
/** Polegar: base do metacarpo e comprimento das duas falanges. */
const CARPUS: Vec = [.7, 1.55, .3], THUMB = [3.0, 1.95];
/** Eixo punho → cotovelo e posição do punho sobre ele, usados pelas pregas da pele. */
export const ARM_AXIS = V([.55, .13, .82]).normalize(), WRIST_AT = -9.0;

/** Uma articulação: juntas da base à ponta e, em cada osso, para que lado fica a polpa. */
type Chain = { at: THREE.Vector3[]; palm: THREE.Vector3[] };
const lathe = (rows: Knot[], a: number, b: number): Knot[] => rows.map(([t, s, p, k]) => { const g = a + (b - a) * t; return [t, s * g, p * g, k * g]; });
/** Perfis relativos à meia-largura: junta larga, haste mais fina, polpa entre as pregas, costas planas. */
const PROXIMAL: Knot[] = [[0, 1, 1, .95], [.22, .97, 1.0, .88], [.42, .94, .90, .82], [.66, .95, 1.0, .80], [.90, .99, .93, .86], [1, 1.0, .90, .88]];
const MIDDLE: Knot[] = [[0, 1.0, .90, .88], [.14, .99, .93, .84], [.42, .945, 1.0, .77], [.70, .96, .87, .80], [.80, .97, .90, .83], [1, .99, .98, .82]];
const DISTAL: Knot[] = [[0, .99, .98, .82], [.30, 1.02, 1.04, .76], [.65, 1.04, 1.06, .72], [1, .99, .98, .70]];
function digit(name: string, { at: j, palm }: Chain, g: number[]): Group {
  return { name, join: .3, shapes: [PROXIMAL, MIDDLE, DISTAL].map((rows, i) => limb(j[i], j[i + 1], palm[i], lathe(rows, g[i], g[i + 1]), i ? .14 : .3, [1, i === 2 ? 1.04 : 1])) };
}
const PROXIMAL_THUMB: Knot[] = [[0, 1.26, 1.16, 1.12], [.35, 1.12, 1.10, .95], [.75, 1.10, .98, .90], [1, 1.14, .92, .96]];
const DISTAL_THUMB: Knot[] = [[0, 1.13, .92, .96], [.25, 1.14, 1.04, .86], [.62, 1.12, 1.10, .76], [1, .93, .90, .66]];
function thumbOf({ at: j, palm }: Chain, pad = 1): Group {
  return { name: 'thumb', join: .3, shapes: [limb(j[0], j[1], palm[0], PROXIMAL_THUMB, .3), limb(j[1], j[2], palm[1], DISTAL_THUMB.map(([t, s, p, k]) => [t, s, p * (1 + (pad - 1) * t), k]), .16, [1, 1.02])] };
}
/** Orientação da mão em volta da burquinha. */
type Frame = { place(v: Vec): THREE.Vector3; along: THREE.Vector3; across: THREE.Vector3; out: THREE.Vector3 };
/** `heading` é para onde os metacarpos apontam, `roll` quanto a palma olha para cima e `marble` onde está a burquinha na mão. */
function frame(heading: Vec, roll: number, marble: Vec): Frame {
  const along = V(heading).normalize(), side = new THREE.Vector3().crossVectors(along, new THREE.Vector3(0, 1, 0)).normalize(), up = new THREE.Vector3().crossVectors(side, along);
  const across = side.clone().multiplyScalar(Math.sin(rad(roll))).addScaledVector(up, Math.cos(rad(roll))), out = new THREE.Vector3().crossVectors(across, along);
  return { along, across, out, place: ([f, u, n]) => gripCenter.clone().addScaledVector(along, f - marble[0]).addScaledVector(across, u - marble[1]).addScaledVector(out, n - marble[2]) };
}
/** Dedo a partir da dobra acumulada em cada junta e da abertura para o lado do polegar, em graus. Toda junta dobra só para a palma. */
function curl(f: Frame, finger: Finger, bend: Vec, spread: Vec): Chain {
  const list = [f.place(KNUCKLE[finger])], palm: THREE.Vector3[] = [];
  LENGTH[finger].forEach((l, i) => {
    const b = rad(bend[i]), s = rad(spread[i]), ahead = f.along.clone().multiplyScalar(Math.cos(s)).addScaledVector(f.across, Math.sin(s));
    list.push(list[i].clone().addScaledVector(ahead, l * Math.cos(b)).addScaledVector(f.out, l * Math.sin(b))); palm.push(ahead.multiplyScalar(-Math.sin(b)).addScaledVector(f.out, Math.cos(b)));
  });
  return { at: list, palm };
}
/** Polegar pela junta da base e pela direção de cada falange. A polpa fica do lado de dentro da dobra. */
function thumbFrom(f: Frame, [base, mid, tip]: Vec[]): Chain {
  const a = f.place(base), b = a.clone().add(f.place(mid).sub(a).setLength(THUMB[0])), c = b.clone().add(f.place(tip).sub(b).setLength(THUMB[1])), first = b.clone().sub(a).normalize(), last = c.clone().sub(b).normalize(), cos = first.dot(last);
  return { at: [a, b, c], palm: [last.clone().addScaledVector(first, -cos).normalize(), last.clone().multiplyScalar(cos).sub(first).normalize()] };
}
/** Palma, punho e antebraço. A raiz do polegar entra como parâmetro porque o tenar a acompanha. */
function palmOf(f: Frame, root: THREE.Vector3, chains: Record<Finger, Chain>): Group {
  const { place, out, across, along } = f, wrist = place([0, 0, 0]), carpus = place(CARPUS), low = out.clone().addScaledVector(across, .25);
  const belly = out.clone().addScaledVector(across, -.55), knuckles = FINGERS.map(n => chains[n].at[0]), index = knuckles[0];
  const shapes = [
    limb(wrist, wrist.clone().addScaledVector(ARM_AXIS, 25), low, [[0, 2.62, 1.72, 1.62], [.06, 2.55, 1.74, 1.62], [.16, 2.66, 1.98, 1.82], [.34, 3.15, 2.55, 2.4], [.7, 3.95, 3.4, 3.2], [1, 4.3, 3.8, 3.6]], 1.0),
    limb(wrist, place([3.4, -.25, -.1]), out, [[0, 2.55, 1.62, 1.5], [.5, 2.75, 1.45, 1.4], [1, 2.8, 1.1, 1.25]], 1.0),
    ...FINGERS.map((name, i) => limb(place([1.6, KNUCKLE[name][1] * .42, -.15]), knuckles[i], out, lathe([[0, 1, 1, .95], [.6, .98, 1.0, .88], [.86, 1.02, 1.16, .92], [1, 1, 1.02, .95]], 1.1, GIRTH[name][0]), .8)),
    limb(place([.7, -1.9, .35]), place([6.2, -3.15, .65]), out.clone().addScaledVector(across, -.5), [[0, .95, .95, .9], [.35, 1.3, 1.45, 1.0], [.75, 1.1, 1.15, .9], [1, .9, .9, .8]], .8), // hipotenar
    limb(carpus, root, belly, [[0, 1.05, 1.0, .95], [.3, 1.45, 1.6, 1.08], [.6, 1.74, 1.88, 1.16], [.88, 1.45, 1.42, 1.18], [1, 1.28, 1.18, 1.14]], 1.15), // tenar sobre o metacarpo do polegar
    limb(place([2.4, .5, .5]), root.clone().lerp(carpus, .22), out, [[0, 1.1, 1.0, .8], [.5, 1.5, 1.4, .95], [1, 1.25, 1.2, .95]], .9), // adutor
    limb(root.clone().lerp(carpus, .12), index.clone().addScaledVector(along, -1.1), out, [[0, 1.05, .8, .8], [.5, .9, .5, .55], [1, 1.0, .8, .8]], .9), // pele entre o polegar e o indicador
  ];
  FINGERS.slice(1).forEach((name, i) => { // pele entre dedos vizinhos, até o terço da falange
    const [a, b] = [chains[FINGERS[i]], chains[name]], [da, db] = [a, b].map(c => c.at[1].clone().sub(c.at[0]));
    if (da.angleTo(db) < rad(38)) shapes.push(limb(a.at[0].clone().addScaledVector(da, .27), b.at[0].clone().addScaledVector(db, .27), a.palm[0].clone().add(b.palm[0]), [[0, .62, .62, .7], [1, .62, .62, .7]], .5));
  });
  return { name: 'palm', join: .24, shapes };
}

/** Vincos: pontos em 3D, levados à pele no sentido contrário a `out`; largura e profundidade em cm, escurecimento. */
type Crease = { on: string; points: THREE.Vector3[]; out: THREE.Vector3; width: number; depth: number; dark: number };
/** Unha nas costas da ponta de um dedo, traçada de fora para dentro. `seat` acompanha a polpa desse dedo. */
type Nail = { finger: string; back: { centre: THREE.Vector3; along: THREE.Vector3; out: THREE.Vector3; half: [number, number] }; bone: number; seat?: string };
/** Variações de cor da pele: ponto em cm no espaço da mão, alcance, cor e força. */
type Flush = [at: THREE.Vector3, radius: number, colour: [number, number, number], strength: number];

const FAR_GAP = 9;
/** Oclusão: distância (cm) e peso de cada amostra. */
const OCCLUSION = [[.18, .20], [.45, .30], [1.0, .32], [1.9, .30]];
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const joined = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * h * k / 6; };
/** Trabalho em fatias: quem consome decide quando parar para respirar. */
type Work<T> = Generator<void, T, void>;
const BLOCK = 4;
/**
 * Surface nets em fatias: uma malha contínua. O campo é avaliado por inteiro só nos blocos por onde a pele pode passar;
 * nos outros vem dos cantos do bloco, o que basta para a oclusão.
 */
function* surface(groups: Group[], step: number): Work<{ geometry: THREE.BufferGeometry; sample(x: number, y: number, z: number): number }> {
  const all = new THREE.Box3(); for (const g of groups) for (const s of g.shapes) all.union(new THREE.Box3(s.min, s.max));
  const { min } = all.expandByScalar(step * 4), [bx, by, bz] = all.getSize(new THREE.Vector3()).toArray().map(v => Math.ceil(v / step / BLOCK)), [nx, ny, nz] = [bx, by, bz].map(v => v * BLOCK + 1);
  const plane = nx * ny, grid = new Float32Array(plane * nz), wide = BLOCK * step, p = new THREE.Vector3(), row = bx + 1, slab = row * (by + 1), corner = new Float32Array(slab * (bz + 1)), near = wide * .5 * Math.sqrt(3) * 1.25; yield;
  for (let k = 0, q = 0; k <= bz; k++) for (let j = 0; j <= by; j++) { for (let i = 0; i <= bx; i++, q++) corner[q] = field(groups, p.set(min.x + i * wide, min.y + j * wide, min.z + k * wide)); if (!(j & 3)) yield; }
  const pos: number[] = [], index: number[] = [], off = [0, 1, nx, nx + 1, plane, plane + 1, plane + nx, plane + nx + 1], busy: number[] = [];
  const fill = (i: number, j: number, k: number) => {
    const q = k * slab + j * row + i, c = [corner[q], corner[q + 1], corner[q + row], corner[q + row + 1], corner[q + slab], corner[q + slab + 1], corner[q + slab + row], corner[q + slab + row + 1]];
    const base = (k * plane + j * nx + i) * BLOCK, lu = i === bx - 1 ? BLOCK : BLOCK - 1, lv = j === by - 1 ? BLOCK : BLOCK - 1, lw = k === bz - 1 ? BLOCK : BLOCK - 1, x0 = min.x + i * wide, y0 = min.y + j * wide, z0 = min.z + k * wide, h = wide / 2;
    let least = FAR_GAP; for (const v of c) least = Math.min(least, Math.abs(v));
    if (least < near) {
      const worth: [number, Shape[]][] = [];
      for (const g of groups) { const list = g.shapes.filter(s => { const r = s.blend + g.join + near; return x0 + h > s.min.x - r && x0 + h < s.max.x + r && y0 + h > s.min.y - r && y0 + h < s.max.y + r && z0 + h > s.min.z - r && z0 + h < s.max.z + r && s.dist(x0 + h, y0 + h, z0 + h) < near + r; }); if (list.length) worth.push([g.join, list]); }
      for (let w = 0; w <= lw; w++) for (let v = 0; v <= lv; v++) for (let u = 0; u <= lu; u++) {
        const x = x0 + u * step, y = y0 + v * step, z = z0 + w * step; let d = FAR_GAP;
        for (let n = 0; n < worth.length; n++) { const list = worth[n][1]; let e = FAR_GAP; for (let m = 0; m < list.length; m++) e = joined(e, list[m].dist(x, y, z), list[m].blend); d = joined(d, e, worth[n][0]); }
        grid[base + w * plane + v * nx + u] = d;
      }
      busy.push(base); return true;
    }
    for (let w = 0; w <= lw; w++) for (let v = 0; v <= lv; v++) {
      const a = w / BLOCK, b = v / BLOCK, l = (c[0] * (1 - b) + c[2] * b) * (1 - a) + (c[4] * (1 - b) + c[6] * b) * a, r = (c[1] * (1 - b) + c[3] * b) * (1 - a) + (c[5] * (1 - b) + c[7] * b) * a, to = base + w * plane + v * nx;
      for (let u = 0; u <= lu; u++) grid[to + u] = l + (r - l) * u / BLOCK;
    }
    return false;
  };
  let filled = 0; for (let k = 0; k < bz; k++) for (let j = 0; j < by; j++) { for (let i = 0; i < bx; i++) if (fill(i, j, k) && !(++filled & 15)) yield; if (!(j & 7)) yield; }
  yield; const cell = new Int32Array(grid.length), cells: number[] = [];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]; let count = 0;
  for (const base of busy) {
    if (!(++count & 63)) yield;
    for (let w = 0; w < BLOCK; w++) for (let v = 0; v < BLOCK; v++) for (let u = 0, q = base + w * plane + v * nx; u < BLOCK; u++, q++) {
      let mask = 0; for (let c = 0; c < 8; c++) if (grid[q + off[c]] < 0) mask |= 1 << c;
      if (mask === 0 || mask === 255) continue;
      let x = 0, y = 0, z = 0, n = 0;
      for (const [a, b] of edges) {
        if (((mask >> a) & 1) === ((mask >> b) & 1)) continue;
        const va = grid[q + off[a]], vb = grid[q + off[b]], t = va / (va - vb);
        x += (a & 1) + ((b & 1) - (a & 1)) * t; y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++;
      }
      const k = Math.floor(q / plane), j = Math.floor(q % plane / nx), i = q % nx;
      cells.push(q); cell[q] = cells.length; pos.push(min.x + (i + x / n) * step, min.y + (j + y / n) * step, min.z + (k + z / n) * step);
    }
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => { const A = cell[a] - 1, B = cell[b] - 1, C = cell[c] - 1, D = cell[d] - 1; if (flip) index.push(A, C, B, A, D, C); else index.push(A, B, C, A, C, D); };
  let turn = 0;
  for (const q of cells) {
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
  const only = groups.filter(g => g.name === nail.finger), { centre, along, out, half } = nail.back, across = new THREE.Vector3().crossVectors(along, out);
  const pos: number[] = [], param: number[] = [], index: number[] = [], N = 20, rim: THREE.Vector3[] = [], mid = new THREE.Vector3(), inward = out.clone().negate();
  const spot = (u: number, v: number) => { const from = centre.clone().addScaledVector(along, u * half[0]).addScaledVector(across, v * half[1]).addScaledVector(out, 2); return trace(only, from, inward, 0, 4) ?? from; };
  const shape = (u: number, v: number) => { // quadrado → oval; a borda livre é um pouco mais cheia que a base
    const n = u < 0 ? 2 : 2.25, l = Math.max(Math.abs(u), Math.abs(v)) / ((Math.abs(u) ** n + Math.abs(v) ** n) ** (1 / n) || 1);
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
  const g = new THREE.Vector3();
  const grad = (p: THREE.Vector3) => { const h = .02, d = (x: number, y: number, z: number) => groupDistance(only[0], p.x + x, p.y + y, p.z + z); return g.set(d(h, 0, 0) - d(-h, 0, 0), d(0, h, 0) - d(0, -h, 0), d(0, 0, h) - d(0, 0, -h)).normalize(); };
  const normal = grad(mid).clone();
  for (let q = 0; q < pos.length / 3; q++) {
    const p = new THREE.Vector3(pos[q * 3], pos[q * 3 + 1], pos[q * 3 + 2]), u = param[q * 2], v = param[q * 2 + 1], o = u < 0 ? 2 : 2.25, edge = (Math.abs(u) ** o + Math.abs(v) ** o) ** (1 / o);
    const n = grad(p).clone();
    p.addScaledVector(n, .024 + .026 * (1 - edge ** 3) + .012 * smooth(.45, 1, u));
    if (edge > .985) p.addScaledVector(n, -.05); // a borda some no sulco: de lado não se vê a face de baixo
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
  const { groups } = model;
  const { geometry, sample } = yield* surface(groups, step);
  const position = geometry.getAttribute('position') as THREE.BufferAttribute, normal = geometry.getAttribute('normal') as THREE.BufferAttribute, count = position.count;
  const nails: (Nail & { geometry: THREE.BufferGeometry; rim: THREE.Vector3[] })[] = []; for (const n of model.nails) nails.push({ ...n, ...yield* nailMesh(groups, n) });
  // Vincos: polilinhas 3D
  type Seg = { a: THREE.Vector3; b: THREE.Vector3; width: number; depth: number; dark: number; fade: [number, number] };
  const segments: Seg[] = [];
  for (const c of model.creases) {
    yield;
    const set = groups.filter(g => g.name === c.on), pts: THREE.Vector3[] = [], curve = new THREE.CatmullRomCurve3(c.points), inward = c.out.clone().negate();
    for (const q of curve.getPoints(c.points.length * 4)) { const hit = trace(set, q.addScaledVector(c.out, 2.6), inward, 0, 5); if (hit) pts.push(hit); yield; }
    for (let i = 1; i < pts.length; i++) { const t = (i - .5) / pts.length, f = Math.min(1, Math.min(t, 1 - t) * 5 + .15); if (pts[i].distanceTo(pts[i - 1]) < 1.2) segments.push({ a: pts[i - 1], b: pts[i], width: c.width, depth: c.depth * f, dark: c.dark * f, fade: [0, 1] }); }
  }
  for (const n of nails) for (let i = 0; i < n.rim.length; i++) segments.push({ a: n.rim[i], b: n.rim[(i + 1) % n.rim.length], width: .062, depth: .05, dark: .26, fade: [0, 1] });
  const bounds = groups.map(g => g.shapes.reduce((b, s) => b.union(new THREE.Box3(s.min, s.max)), new THREE.Box3())); // grupo além de .62 cm não marca contato
  // os riscos em celas de .5 cm, para não testar todos em cada vértice
  const near = new Map<number, Seg[]>(), room = (x: number, y: number, z: number) => (Math.floor(x * 2) + 200) * 160000 + (Math.floor(y * 2) + 200) * 400 + Math.floor(z * 2) + 200;
  for (const s of segments) {
    const r = s.width * 2.6, lo = s.a.clone().min(s.b).subScalar(r), hi = s.a.clone().max(s.b).addScalar(r);
    for (let x = Math.floor(lo.x * 2); x <= hi.x * 2; x++) for (let y = Math.floor(lo.y * 2); y <= hi.y * 2; y++) for (let z = Math.floor(lo.z * 2); z <= hi.z * 2; z++) { const k = room(x / 2, y / 2, z / 2), list = near.get(k); if (list) list.push(s); else near.set(k, [s]); }
  }
  const beds = nails.map(m => ({ ...m.back, across: new THREE.Vector3().crossVectors(m.back.along, m.back.out) }));
  const tight = new Float32Array(count), ao = new Float32Array(count), groove = new Float32Array(count), tint = new Float32Array(count * 3), detail = new Float32Array(count * 4), p = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Vector3(), { flush } = model;
  const depth = (d: number) => sample(p.x - n.x * d, p.y - n.y * d, p.z - n.z * d);
  const paint = (i: number) => {
    p.fromBufferAttribute(position, i); n.fromBufferAttribute(normal, i);
    const d0 = field(groups, p); p.addScaledVector(n, -d0);
    let shade = 1;
    for (let o = 0; o < OCCLUSION.length; o++) {
      const d = OCCLUSION[o][0], y = p.y + n.y * d, near = Math.min(d, Math.max(0, sample(p.x + n.x * d, y, p.z + n.z * d)), Math.max(0, y) + .15);
      shade *= 1 - OCCLUSION[o][1] * (1 - near / d);
    }
    ao[i] = shade;
    // encontro entre dedos e palma: linha escura de contato
    let sink = 0, dark = 0, first = FAR_GAP, second = FAR_GAP;
    for (let j = 0; j < groups.length; j++) { if (bounds[j].distanceToPoint(p) > .62) continue; const d = groupDistance(groups[j], p.x, p.y, p.z); if (d < first) { second = first; first = d; } else if (d < second) second = d; }
    if (second < .62) dark = .97 * smooth(.62, .05, second) * model.seam(p);
    const list = near.get(room(p.x, p.y, p.z)); if (list) for (let k = 0; k < list.length; k++) {
      const { a, b, width, depth, dark: ink } = list[k], ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, vx = p.x - a.x, vy = p.y - a.y, vz = p.z - a.z, t = Math.max(0, Math.min(1, (vx * ux + vy * uy + vz * uz) / (ux * ux + uy * uy + uz * uz)));
      const x = vx - ux * t, y = vy - uy * t, z = vz - uz * t, l = (x * x + y * y + z * z) / (width * width); if (l > 6.7) continue;
      const g = Math.exp(-l); sink = Math.max(sink, depth * g); dark = Math.max(dark, ink * g);
    }
    for (let k = 0; k < beds.length; k++) { // leito: a pele afunda sob a unha, e o contorno que se vê é o da lâmina
      const { centre, along, out, half, across } = beds[k], x = p.x - centre.x, y = p.y - centre.y, z = p.z - centre.z;
      if (x * x + y * y + z * z > 1.6 || n.dot(out) < .1) continue;
      const u = (x * along.x + y * along.y + z * along.z) / half[0], v = (x * across.x + y * across.y + z * across.z) / half[1];
      sink = Math.max(sink, .055 * smooth(1.22, .98, Math.sqrt(u * u + v * v)));
    }
    model.detail(p, n, detail, i * 4); detail[i * 4 + 3] = 1 - smooth(.5, 1.5, Math.max(-depth(.75), -depth(1.5)));
    tight[i] = Math.max(smooth(.40, .12, second), smooth(0, .03, sink) * .12);
    p.addScaledVector(n, -sink); groove[i] = dark; position.setXYZ(i, p.x, p.y, p.z);
    let r = 1, g = 1, b = 1;
    for (let k = 0; k < flush.length; k++) { const f = flush[k], l = p.distanceToSquared(f[0]) / (f[1] * f[1]); if (l > 6) continue; const w = f[3] * Math.exp(-l), c = f[2]; r *= 1 + (c[0] - 1) * w; g *= 1 + (c[1] - 1) * w; b *= 1 + (c[2] - 1) * w; }
    tint[i * 3] = r; tint[i * 3 + 1] = g; tint[i * 3 + 2] = b;
  };
  for (let i = 0; i < count; i++) { if (!(i & 63)) yield; paint(i); }
  { // no fundo das dobras a malha fica serrilhada: ali cada vértice vai para perto da média dos vizinhos, e o escuro com ele
    const tri = geometry.index!.array, xyz = position.array, some = Array.from({ length: count }, (_, i) => i).filter(i => tight[i] > .01), faces: number[] = [], sum = new Float32Array(count * 4), times = new Uint8Array(count); yield;
    const pick = () => { for (let t = 0; t < tri.length; t += 3) if (tight[tri[t]] > .01 || tight[tri[t + 1]] > .01 || tight[tri[t + 2]] > .01) faces.push(tri[t], tri[t + 1], tri[t + 2]); };
    const relax = () => {
      sum.fill(0); times.fill(0);
      for (let t = 0; t < faces.length; t += 3) for (let j = 0; j < 3; j++) { const a = faces[t + j], b = faces[t + (j + 1) % 3], o = a * 4, u = b * 3; sum[o] += xyz[u]; sum[o + 1] += xyz[u + 1]; sum[o + 2] += xyz[u + 2]; sum[o + 3] += groove[b]; times[a]++; }
      for (const i of some) { const k = tight[i] * .7, m = times[i], o = i * 4, u = i * 3; for (let c = 0; c < 3; c++) xyz[u + c] += (sum[o + c] / m - xyz[u + c]) * k; groove[i] += (sum[o + 3] / m - groove[i]) * k; }
    };
    pick(); yield; for (let round = 0; round < 4; round++) { relax(); yield; }
  }
  yield* smoothNormals(geometry); yield;
  geometry.setAttribute('skinAO', new THREE.BufferAttribute(ao, 1));
  geometry.setAttribute('groove', new THREE.BufferAttribute(groove, 1));
  geometry.setAttribute('tint', new THREE.BufferAttribute(tint, 3));
  // x: osso ou junta logo abaixo da pele (0 a 1); y: polpa e ponta do dedo; z: lado da palma (1) contra as costas (0); w: carne fina, que deixa passar luz
  geometry.setAttribute('detail', new THREE.BufferAttribute(detail, 4));
  const { geometry: rough } = yield* surface(groups, .38); yield* weights(rough, model); yield* correct(rough, model);
  yield* weights(geometry, model); yield* correct(geometry, model, rough);
  for (const nail of nails) { yield* weights(nail.geometry, model, nail.bone); if (nail.seat) yield* seat(nail.geometry, model, nail.seat, nail.bone); }
  geometry.computeBoundingBox();
  return { geometry, nails, rough };
}

/** Posição e giro de um osso em relação ao osso de que ele sai. */
type Turn = { at: THREE.Vector3; turn: THREE.Quaternion };
/** Uma pegada: anatomia no repouso, ossos e as duas poses do teco (fim da carga e fim do estalo). */
type Model = {
  groups: Group[]; nails: Nail[]; creases: Crease[]; flush: Flush[];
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
  /** Os três primeiros números do atributo `detail` num ponto da pele com normal `n`. */
  detail(p: THREE.Vector3, n: THREE.Vector3, out: Float32Array, i: number): void;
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
 * Pegadas. Mão direita, palma para cima e para dentro, apoiada nas costas e no lado do mínimo. Em `reto` os dedos fecham, a ponta do indicador
 * e a do polegar prendem a burquinha; em `volta` e `curva` a mão abre e quem a prende com o polegar é o médio: em `volta`, com a ponta;
 * em `curva`, com o lado da unha e o polegar mais por baixo. `bend` e `spread` são a dobra acumulada e a abertura em cada falange, em graus;
 * o polegar é dado pela junta da base e por pontos na direção de cada falange, medidos a partir da burquinha. `opened` é o dedo que solta, no estalo.
 */
type Bend = [bend: Vec, spread: Vec];
type Pose = { heading: Vec; roll: number; marble: Vec; holder: 'index' | 'middle'; fingers: Record<Finger, Bend>; opened: Bend; thumb: Vec[]; armed: Vec[]; snapped: Vec[] };
const POSES: Record<Grip, Pose> = {
  reto: {
    heading: [-.74, -.06, -.67], roll: 73, marble: [6.78, 3.0, 2.84], holder: 'index',
    fingers: { index: [[26, 132, 182], [5, 3, 2]], middle: [[84, 183, 236], [-1, -2, -2]], ring: [[85, 183, 232], [0, -4, -4]], pinky: [[86, 182, 230], [0, -9, -10]] }, opened: [[19, 106, 146], [6, 6, 6]],
    thumb: [[-4.95, 1.0, .1], [-2.4, 1.65, .95], [-1.72, .2, .62]], armed: [[-5.3, .85, .25], [-3.0, 1.95, 1.7], [-2.95, -.1, 1.1]], snapped: [[-4.45, 1.1, .1], [-1.6, 1.75, .45], [.8, 1.45, .4]],
  },
  volta: {
    heading: [-.42, -.08, -.90], roll: 74, marble: [8.15, .75, 3.86], holder: 'middle',
    fingers: { index: [[16, 38, 50], [6, 3, 0]], middle: [[10, 112, 160], [-1, -2, -3]], ring: [[6, 13, 18], [-10, -11, -11]], pinky: [[9, 18, 25], [-19, -19, -18]] }, opened: [[8, 28, 40], [-1, -1, -1]],
    thumb: [[-4.05, 2.45, -2.16], [-1.5, 1.75, -.66], [-1.65, -.25, -.26]], armed: [[-4.5, 2.6, -1.9], [-2.5, 3.3, -.2], [-2.5, 1.4, .5]], snapped: [[-3.9, 2.3, -2.0], [-1.1, 1.7, -.7], [.7, 1.1, -.5]],
  },
  curva: {
    heading: [-.42, -.08, -.90], roll: 74, marble: [8.06, .75, 3.84], holder: 'middle',
    fingers: { index: [[8, 16, 22], [2, 2, 1]], middle: [[10, 114, 166], [-1, -3, -6]], ring: [[5, 10, 14], [-6, -7, -7]], pinky: [[7, 13, 18], [-12, -11, -10]] }, opened: [[8, 26, 38], [-1, -1, -1]],
    thumb: [[-4.05, 2.15, -2.26], [-1.6, 1.25, -.7], [-1.6, -.75, -.36]], armed: [[-4.5, 2.35, -2.0], [-2.5, 2.9, -.4], [-2.5, 1.0, .35]], snapped: [[-3.9, 2.05, -2.1], [-1.1, 1.4, -.8], [.7, .8, -.6]],
  },
};
function modelOf(grip: Grip): Model {
  const o = POSES[grip], f = frame(o.heading, o.roll, o.marble), from = (list: Vec[]) => thumbFrom(f, list.map(v => v.map((c, i) => c + o.marble[i]) as Vec)), chains = Object.fromEntries(FINGERS.map(n => [n, curl(f, n, ...o.fingers[n])])) as Record<Finger, Chain>;
  const T = from(o.thumb), H = chains[o.holder], girth = GIRTH[o.holder], knuckles = FINGERS.map(n => chains[n].at[0]), palm = palmOf(f, T.at[0], chains), thumb = thumbOf(T), digits = FINGERS.map(n => digit(n, chains[n], GIRTH[n])), holder = digits[FINGERS.indexOf(o.holder)];
  const beside = digits.filter((g, i) => g !== holder && Math.abs(i - FINGERS.indexOf(o.holder)) === 1); // vizinhos do dedo que se mexe
  // 0 = mão, 1 = ponta do polegar, 2 = ponta do dedo que segura, 3 = base do polegar, 4 e 5 = base e meio do dedo que segura
  const bones = [{ parent: 0, at: new THREE.Vector3() }, { parent: 3, at: T.at[1] }, { parent: 5, at: H.at[2] }, { parent: 0, at: T.at[0] }, { parent: 0, at: H.at[0] }, { parent: 4, at: H.at[1] }];
  const turn = (a: Chain, b: Chain, i: number): Turn => ({ at: b.at[i], turn: aim(a.at[i + 1].clone().sub(a.at[i]), b.at[i + 1].clone().sub(b.at[i])) }), opened = curl(f, o.holder, ...o.opened);
  const poses = [o.armed, o.snapped].map((p, k) => { const t = from(p), m = k ? opened : H; return relative(bones, [{ at: new THREE.Vector3(), turn: new THREE.Quaternion() }, turn(T, t, 1), turn(H, m, 2), turn(T, t, 0), turn(H, m, 0), turn(H, m, 1)]); }) as [Turn[], Turn[]];
  const to = (g: Group, p: THREE.Vector3) => groupDistance(g, p.x, p.y, p.z), q = new THREE.Vector3(), ab = new THREE.Vector3();
  const along = (p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3) => { ab.copy(b).sub(a); return q.copy(p).sub(a).dot(ab) / ab.lengthSq(); };
  const seg = (p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3) => { const t = Math.max(0, Math.min(1, along(p, a, b))); return q.addScaledVector(ab, -t).length(); };
  const fixed = (p: THREE.Vector3) => Math.min(to(palm, p), ...beside.map(g => to(g, p))), moving = (p: THREE.Vector3) => Math.min(to(thumb, p), to(holder, p));
  const heel = f.place(CARPUS), reach = new THREE.Box3().setFromPoints([...T.at, ...H.at, heel]).expandByScalar(2.6), J = T.at, M = H.at;
  const local = (g: Group): Group => ({ ...g, shapes: g.shapes.filter(s => reach.intersectsBox(new THREE.Box3(s.min.clone(), s.max.clone()).expandByScalar(s.blend))) }), rest = [palm, thumb, holder, ...beside].map(local);
  return {
    groups: [palm, thumb, ...digits], bones, rest: resting(bones), poses, near: rest, reach,
    posed(bones, k, t) {
      const move = (c: Chain, of: number[]): Chain => ({ at: c.at.map((v, i) => v.clone().applyMatrix4(bones[of[Math.min(i, of.length - 1)]])), palm: c.palm.map((v, i) => v.clone().transformDirection(bones[of[i]])) }), moved = move(T, [3, 1]);
      return [local(palmOf(f, moved.at[0], chains)), thumbOf(moved, 1 + (k ? .12 : .05) * t), digit(o.holder, move(H, [4, 5, 2]), girth), ...rest.slice(3)];
    },
    pull(p) {
      const df = fixed(p), dt = to(thumb, p), dm = to(holder, p), a = along(p, J[0], J[1]), bend = smooth(-.4, .4, seg(p, J[0], J[1]) - seg(p, J[1], J[2]));
      const t = smooth(-(1.4 - 1.1 * smooth(.3, 1, a + bend) - .15 * bend), .12, df - dt) * smooth(-.1, .15, dm - dt) * Math.max(bend, smooth(0, .6, a));
      const [x, y, z] = [0, 1, 2].map(i => seg(p, M[i], M[i + 1])), far = smooth(-.4, .4, x - Math.min(y, z)), end = far * smooth(-.35, .35, y - z), m = Math.max(far * smooth(-.1, .15, df - dm), smooth(-.35, .15, df - dm) * smooth(-.05, .35, along(p, M[0], M[1]))) * smooth(-.1, .15, dt - dm) * (1 - t);
      return [Math.max(0, 1 - t - m), t * bend, m * end, t * (1 - bend), m * (1 - far), m * (far - end)];
    },
    slip(p) {
      const df = fixed(p), dm = moving(p), joint = Math.min(p.distanceTo(J[1]), p.distanceTo(M[1]), p.distanceTo(M[2]));
      return [dm < df ? Math.max(1 - smooth(.25, .9, df - dm), .7 * (1 - smooth(1.1, 1.8, joint))) : 1 - smooth(.5, 1.4, dm), smooth(.15, .7, Math.abs(df - dm))];
    },
    still: p => seg(p, heel, J[0]) > 3.2, seam: p => smooth(1.3, 2.3, Math.min(...knuckles.map(k => p.distanceTo(k)), p.distanceTo(J[0]) / 1.3)), side: p => fixed(p) - moving(p), detail: anatomy(f, chains, T),
    nails: [nailOn('thumb', J[1], J[2], T.palm[1], 1, [.62, .54]), ...FINGERS.filter(n => grip === 'reto' || n === o.holder).map(n => nailOn(n, chains[n].at[2], chains[n].at[3], chains[n].palm[2], n === o.holder ? 2 : 0, [.56 * GIRTH[n][3] / .88, .50 * GIRTH[n][3] / .88]))],
    ...markings(f, chains, T),
  };
}
/** Diz, para cada ponto da pele, se há osso logo abaixo, se é polpa e de que lado da mão está. */
function anatomy(f: Frame, chains: Record<Finger, Chain>, T: Chain): Model['detail'] {
  type Bit = { a: THREE.Vector3; d: THREE.Vector3; l: number; palm: THREE.Vector3; r: number; last: boolean };
  const bits: Bit[] = [], joints: { at: THREE.Vector3; r: number }[] = [];
  const add = ({ at, palm }: Chain, g: number[]) => palm.forEach((side, i) => { const d = at[i + 1].clone().sub(at[i]), l = d.length(); bits.push({ a: at[i], d: d.divideScalar(l), l, palm: side, r: (g[i] + g[i + 1]) / 2, last: i === palm.length - 1 }); joints.push({ at: at[i], r: g[i] }); });
  for (const n of FINGERS) add(chains[n], GIRTH[n]); add(T, [1.2, 1.1, 1.0]);
  const styloid = f.place([-.9, -2.0, -.9]); joints.push({ at: styloid, r: .9 });
  return (p, n, out, i) => {
    let best = .45, bone = 0, pulp = 0, side = f.out;
    for (const b of bits) {
      const x = p.x - b.a.x, y = p.y - b.a.y, z = p.z - b.a.z, h = x * b.d.x + y * b.d.y + z * b.d.z, t = h < 0 ? 0 : h > b.l ? b.l : h, off = Math.sqrt(x * x + y * y + z * z - h * h + (h - t) * (h - t)) - b.r;
      if (off < best) { best = off; side = b.palm; pulp = b.last ? smooth(.1, .75, h / b.l) * smooth(-.5, .4, n.dot(b.palm) + .8 * n.dot(b.d)) : 0; }
    }
    const palm = smooth(-.45, .45, n.dot(side));
    for (const j of joints) { const d = Math.sqrt(p.distanceToSquared(j.at)) / j.r; if (d < 1.6) bone = Math.max(bone, smooth(1.55, .9, d)); }
    out[i] = bone * (1 - .75 * palm); out[i + 1] = pulp; out[i + 2] = palm;
  };
}
/** Unha nas costas da última falange. */
function nailOn(finger: string, joint: THREE.Vector3, tip: THREE.Vector3, palm: THREE.Vector3, bone: number, half: [number, number]): Nail {
  const along = tip.clone().sub(joint).normalize();
  return { finger, bone, ...(finger === 'thumb' ? { seat: finger } : {}), back: { centre: tip.clone().addScaledVector(along, -.08), along, out: palm.clone().negate(), half } };
}
/** Pregas das juntas, linhas da palma e pontas mais coradas. */
function markings(f: Frame, chains: Record<Finger, Chain>, T: Chain): { creases: Crease[]; flush: Flush[] } {
  const creases: Crease[] = [], flush: Flush[] = [], blush = (p: THREE.Vector3, r: number, k: number, c: Vec = [1.10, .76, .66]) => { flush.push([p, r, c, k]); };
  /** Arco transversal ao osso, do lado `out`. */
  const ring = (on: string, centre: THREE.Vector3, dir: THREE.Vector3, out: THREE.Vector3, half: number, bow: number, width: number, depth: number, dark: number) => {
    const side = new THREE.Vector3().crossVectors(out, dir).normalize(); creases.push({ on, points: [-1, -.5, 0, .5, 1].map(u => centre.clone().addScaledVector(side, u * half).addScaledVector(dir, -bow * u * u)), out, width: Math.max(width, .11), depth, dark });
  };
  for (const n of FINGERS) {
    const { at: j, palm } = chains[n], g = GIRTH[n], dir = palm.map((_, i) => j[i + 1].clone().sub(j[i]).normalize());
    const flat = (i: number) => dir[i - 1].angleTo(dir[i]) < rad(40);
    // na palma: a prega da base fica no terço inicial da falange; a do meio, 2 a 3 mm antes da junta; a da ponta, 7 a 8 mm antes
    if (dir[0].dot(f.along) > .8) for (const off of [0, .2]) ring(n, j[0].clone().addScaledVector(dir[0], 1.55 + off), dir[0], palm[0], g[0] * .85, .12, .085, .05 - off * .1, .42 - off);
    if (flat(1)) for (const off of [-.36, -.12]) ring(n, j[1].clone().addScaledVector(dir[0], off), dir[0], palm[0], g[1] * .85, .1, .08, .05, .40);
    if (flat(2)) ring(n, j[2].clone().addScaledVector(dir[1], -.62), dir[1], palm[1], g[2] * .85, .08, .085, .055, .42);
    // nas costas: a junta da ponta tem uma linha, a do meio umas três
    for (const [i, offs] of [[2, [-.05, .16]], [1, [-.28, -.02, .24]]] as const) for (const off of offs) ring(n, j[i].clone().addScaledVector(dir[i - 1], off), dir[i - 1], palm[i - 1].clone().negate(), g[i] * .6, off * .5, .06, .016, .13);
    blush(j[3], 1.2, .7); blush(j[2].clone().addScaledVector(palm[1], -.6), 1.0, .35, [1.03, .84, .76]); blush(j[1].clone().addScaledVector(palm[0], -.7), 1.1, .35, [1.03, .84, .76]);
  }
  const [root, mid, end] = T.at, first = mid.clone().sub(root).normalize(), last = end.clone().sub(mid).normalize();
  for (const off of [-.1, .16]) ring('thumb', mid.clone().addScaledVector(first, off), first, T.palm[0].clone().negate(), .75, off * .5, .07, .02, .15);
  ring('thumb', root.clone().addScaledVector(first, .75), first, T.palm[0], 1.1, -.12, .12, .07, .42); // prega da base
  if (first.angleTo(last) < rad(40)) ring('thumb', mid.clone().addScaledVector(first, -.2), first, T.palm[0], .95, .1, .09, .05, .4);
  blush(end, 1.3, .6, [1.08, .80, .70]);
  const palm = (points: Vec[], width: number, depth: number, dark: number) => creases.push({ on: 'palm', points: points.map(f.place), out: f.out, width, depth, dark });
  palm([[7.3, 2.6, 1.2], [6.3, 1.4, 1.2], [4.9, .5, 1.2], [3.2, -.05, 1.2], [1.4, 0, 1.2]], .15, .10, .55); // em volta do tenar
  palm([[7.1, 2.3, 1.2], [6.6, .8, 1.2], [5.7, -1.1, 1.2], [4.7, -2.5, 1.2]], .12, .07, .45); palm([[7.9, 1.1, 1.2], [7.4, -.5, 1.2], [6.7, -2.2, 1.2], [5.9, -3.7, 1.2]], .12, .07, .45);
  palm([[.1, 1.9, 1.2], [.35, .7, 1.2], [.35, -.7, 1.2], [.05, -2.0, 1.2]], .10, .05, .40); palm([[-.6, 2.0, 1.2], [-.45, .7, 1.2], [-.45, -.7, 1.2], [-.7, -2.0, 1.2]], .08, .035, .28); // dobras do punho
  blush(f.place([4.6, -3, 1.3]), 1.9, .5, [1.05, .86, .82]); blush(f.place([7.3, -.6, .8]), 1.7, .5, [1.05, .86, .82]); blush(root.clone().lerp(f.place(CARPUS), .4), 2.0, .35, [1.04, .88, .84]);
  return { creases, flush };
}

function* weights(geometry: THREE.BufferGeometry, model: Model, fixed?: number): Work<void> {
  const pos = geometry.getAttribute('position'), index = new Uint16Array(pos.count * 4), weight = new Float32Array(pos.count * 4), p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i); weight[i * 4] = 1; if (fixed === undefined && !(i & 63)) yield;
    if (fixed !== undefined) index[i * 4] = fixed;
    else if (model.reach.containsPoint(p)) {
      const w = model.pull(p); weight[i * 4] = w[0]; // os ossos 1 a 3 ficam na posição do seu número; os outros, na que sobrar
      for (const b of w[5] > w[4] ? [1, 2, 3, 5, 4] : [1, 2, 3, 4, 5]) if (w[b] > 0) { let slot = b; if (b > 3) for (slot = 3; slot && (w[slot] > 0 || weight[i * 4 + slot]); slot--); if (slot) { index[i * 4 + slot] = b; weight[i * 4 + slot] = w[b]; } }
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
    p.fromBufferAttribute(pos, i); if (!(i & 255)) yield; if (!model.reach.containsPoint(p)) continue;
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
        if (!(++turn & 63)) yield;
        if (w.getX(i) < 1) p.fromArray(moved, i * 3).applyMatrix4(blend(i)).toArray(moved, i * 3);
        settle(i, 2); if (free[i]) { p.fromArray(own, i * 3); if (w.getX(i) < 1) { const l = p.length(); p.transformDirection(blend(i)).multiplyScalar(l); } p.toArray(turnedOwn, i * 3); }
      }
      for (let round = 1; round <= (guide ? POLISH : ROUNDS); round++) {
        mean(moved); yield;
        for (const i of sliding) if (count[i]) for (let c = i * 3; c < i * 3 + 3; c++) moved[c] += (sum[c] / count[i] - moved[c] - turnedOwn[c]) * free[i] * .6;
        if (round % (guide ? 12 : 8) === 0) for (const i of sliding) { settle(i, 2); if (!(++turn & 63)) yield; }
      }
    }
    let turn = 0; for (const i of active) { settle(i, 4); if (!(++turn & 63)) yield; }
    const posed = new THREE.BufferGeometry(); posed.setAttribute('position', new THREE.BufferAttribute(moved, 3)); posed.setIndex(geometry.index); yield* smoothNormals(posed); yield;
    const turned = posed.getAttribute('normal'), dp = new Float32Array(n * 3), dn = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) if (touched[i]) {
      if (!(++turn & 63)) yield;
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
    if (!(i & 511)) yield;
    const k = key(p.x, p.y, p.z), list = cells.get(k); if (list) list.push(i); else cells.set(k, [i]); sides[i / 3] = side(gp, i); }
  const links = new Map<number, [number, number][]>();
  for (const v of active) {
    if (!(v & 255)) yield;
    const i = v * 3, own = side(fp, i), found: [number, number][] = []; let total = 0;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) for (const j of cells.get(key(fp[i] + a * size, fp[i + 1] + b * size, fp[i + 2] + c * size)) ?? []) {
      const far = (gp[j] - fp[i]) ** 2 + (gp[j + 1] - fp[i + 1]) ** 2 + (gp[j + 2] - fp[i + 2]) ** 2, facing = Math.max(.05, gn[j] * fn[i] + gn[j + 1] * fn[i + 1] + gn[j + 2] * fn[i + 2]), f = Math.exp(-far * 14 - 12 * (sides[j / 3] - own) ** 2) * facing * facing;
      if (far < size * size) { found.push([j / 3, f]); total += f; }
    }
    links.set(v, found.map(([j, f]) => [j, f / total]));
  }
  return (v: number, from: ArrayLike<number>, wide: number, out: Float32Array) => { for (const [j, f] of links.get(v)!) for (let c = 0; c < wide; c++) out[v * wide + c] += from[j * wide + c] * f; };
}

/** Uma mão esculpida, só com números: pode ser feita em outra linha de execução (`sculptor.ts`) e entregue pronta. */
export type Carved = { geometry: THREE.BufferGeometry; rough: THREE.BufferGeometry; nails: { geometry: THREE.BufferGeometry }[] };
// pregas de 1 a 1,5 mm precisam de malha mais fina que a pedida até aqui
const carve = (model: Model, step: number): Work<Carved> => sculpt(model, step * .86);
type Packed = { index: THREE.TypedArray; attributes: [string, THREE.TypedArray, number][]; morphs: [string, THREE.TypedArray[]][] };
const pack = (g: THREE.BufferGeometry): Packed => ({ index: g.index!.array, attributes: Object.entries(g.attributes).map(([name, a]) => [name, a.array, a.itemSize]), morphs: Object.entries(g.morphAttributes).map(([name, list]) => [name, list!.map(a => a.array)]) });
function unpack({ index, attributes, morphs }: Packed) {
  const g = new THREE.BufferGeometry(); g.setIndex(new THREE.BufferAttribute(index, 1)); for (const [name, array, size] of attributes) g.setAttribute(name, new THREE.BufferAttribute(array, size));
  for (const [name, list] of morphs) { g.morphAttributes[name as 'position' | 'normal'] = list.map(a => new THREE.BufferAttribute(a, 3)); g.morphTargetsRelative = true; } return g;
}
export type Parcel = ReturnType<typeof parcel>;
/** Embala os números de uma mão, sem copiar nada na entrega: `loads` diz o que transferir. */
export const carving = (grip: Grip, step: number) => carve(modelOf(grip), step);
export function parcel(grip: Grip, { geometry, rough, nails }: Carved) {
  const parts = [geometry, rough, ...nails.map(n => n.geometry)].map(pack);
  const loads = [...new Set(parts.flatMap(p => [p.index, ...p.attributes.map(a => a[1]), ...p.morphs.flatMap(m => m[1])].map(a => a.buffer as ArrayBuffer)))]; return { grip, parts, loads };
}

type Built = { group: THREE.Group; model: Model; bones: THREE.Bone[]; skin: THREE.SkinnedMesh; caster: THREE.SkinnedMesh; nails: THREE.SkinnedMesh[] };
/** Esfera em volta da malha em repouso. Só serve para ordenar o desenho; sem ela o Three.js deforma os 60 mil vértices em JavaScript na primeira vez que a pegada aparece. */
const around = (g: THREE.BufferGeometry) => new THREE.Box3().setFromBufferAttribute(g.getAttribute('position') as THREE.BufferAttribute).getBoundingSphere(new THREE.Sphere());
const STEP = new THREE.Vector3(), TURN = new THREE.Quaternion();
/** Giro da mão de pé: a inclinação para baixo e um pouco do antebraço vindo mais de trás. */
const LEVEL = new THREE.Quaternion(), STANDING = new THREE.Quaternion().setFromEuler(new THREE.Euler(rad(24), rad(8), 0, 'YXZ'));

export class StreetHand {
  readonly root = new THREE.Group();
  /** Malha e unhas da pegada à mostra. As unhas do polegar, que em `reto` nascem escondidas, ficam em `thumbNail`. */
  skin!: THREE.SkinnedMesh;
  nails: THREE.SkinnedMesh[] = [];
  thumbNail!: THREE.SkinnedMesh;
  private readonly built: Partial<Record<Grip, Built>> = {};
  private readonly works: Partial<Record<Grip, Work<Built>>> = {};
  private wanted: Grip = 'reto';
  private stood = 0;
  private shown?: Grip;
  /** Quanto de cada pose final está aplicado: [carga, estalo]. */
  private readonly flex = { value: new THREE.Vector2() };
  private readonly unseen = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  private readonly material: THREE.Material;
  private readonly nail: THREE.Material;
  private readonly step: number;
  /** `now` falso deixa a mão vazia: a primeira pegada chega depois, por `adopt` ou `prepare`. */
  constructor(material: THREE.Material, nail: THREE.Material, step = .14, now = true) {
    this.material = material; this.nail = nail; this.step = step;
    const compile = material.onBeforeCompile; // a dobra muda de lugar com o polegar: oclusão e sulco acompanham
    material.onBeforeCompile = (shader, renderer) => {
      compile.call(material, shader, renderer); shader.uniforms.flexed = this.flex;
      shader.vertexShader = 'attribute vec4 flex;uniform vec2 flexed;\n' + shader.vertexShader.replace('vAO=skinAO;vGroove=groove;', 'vAO=clamp(skinAO+dot(flex.xz,flexed),0.,1.);vGroove=clamp(groove+dot(flex.yw,flexed),0.,1.);');
    };
    if (now) { this.prepare('reto', Infinity); this.pose(0, 0); }
  }
  /** Pegada à mostra. */
  get grip() { return this.shown!; } // indefinida até a primeira chegar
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
  /** Recebe uma pegada esculpida fora daqui. */
  adopt({ grip, parts }: Pick<Parcel, 'grip' | 'parts'>) { const [geometry, rough, ...nails] = parts.map(unpack); this.built[grip] ??= this.assemble(modelOf(grip), { geometry, rough, nails: nails.map(geometry => ({ geometry })) }); delete this.works[grip]; }
  /** Põe uma pegada em cena por um instante, mesmo com a mão escondida, para `draw` mandar tudo dela para a placa de vídeo. */
  rehearse(grip: Grip, draw: () => void) { const { group } = this.built[grip]!, { visible } = this.root; this.root.visible = true; this.root.add(group); draw(); if (grip !== this.shown) this.root.remove(group); this.root.visible = visible; }
  /** Malhas de mentira, com os mesmos ingredientes das de verdade: servem para compilar pele e unhas antes de a mão existir. */
  sketch() {
    const group = new THREE.Group(), of = (material: THREE.Material, morphs: ('position' | 'normal')[]) => { const g = new THREE.BufferGeometry(), a = new THREE.BufferAttribute(new Float32Array(9), 3); for (const n of ['position', 'normal']) g.setAttribute(n, a); for (const n of morphs) { g.morphAttributes[n] = [a, a]; g.morphTargetsRelative = true; } group.add(Object.assign(new THREE.SkinnedMesh(g, material), { receiveShadow: true })); };
    of(this.material, ['position', 'normal']); of(this.unseen, ['position', 'normal']); of(this.nail, ['position']); of(this.nail, []); return group;
  }
  private *build(grip: Grip): Work<Built> { const model = modelOf(grip); return this.assemble(model, yield* carve(model, this.step)); }
  private assemble(model: Model, { geometry, rough, nails: plates }: Carved): Built {
    const group = new THREE.Group(), bones = model.bones.map(() => new THREE.Bone()); model.bones.forEach((b, i) => { if (i) bones[b.parent].add(bones[i]); });
    bend(model, bones, 0, 0);
    const skin = new THREE.SkinnedMesh(geometry, this.material); skin.add(bones[0]); skin.updateMatrixWorld(true); skin.bind(new THREE.Skeleton(bones));
    // Quem faz a sombra é uma cópia com poucos triângulos, que não aparece na imagem: a sombra é refeita a cada quadro.
    const caster = new THREE.SkinnedMesh(rough, this.unseen); caster.bind(skin.skeleton, skin.bindMatrix); caster.castShadow = true;
    const nails = plates.map(n => { const mesh = new THREE.SkinnedMesh(n.geometry, this.nail); mesh.bind(skin.skeleton, skin.bindMatrix); return mesh; });
    for (const mesh of [skin, ...nails]) mesh.receiveShadow = true;
    for (const mesh of [skin, caster, ...nails]) { mesh.frustumCulled = false; mesh.boundingSphere = around(mesh.geometry); group.add(mesh); }
    return { group, model, bones, skin, caster, nails };
  }
  private show(grip: Grip) {
    const b = this.built[grip]!; if (this.shown) this.root.remove(this.built[this.shown]!.group);
    this.root.add(b.group); this.lean(b.group); this.shown = grip; this.skin = b.skin; this.nails = b.nails.filter((_, i) => !b.model.nails[i].seat); this.thumbNail = b.nails.find((_, i) => b.model.nails[i].seat)!;
  }
  /**
   * Postura: 0 agachado, com as costas da mão no chão; 1 de pé, com a mão solta no ar. De pé o olho fica mais alto e olha mais para
   * baixo; a mão inclina para ele em torno da burquinha, que não sai do lugar: os dedos sobem e o antebraço desce uns 10 cm, na direção do cotovelo.
   */
  stance(t: number) { if (t === this.stood) return; this.stood = t; const b = this.shown && this.built[this.shown]; if (b) this.lean(b.group); }
  private lean(group: THREE.Group) { group.quaternion.slerpQuaternions(LEVEL, STANDING, this.stood); group.position.copy(gripCenter).sub(STEP.copy(gripCenter).applyQuaternion(group.quaternion)); }
  /**
   * charge: o polegar arma, com a base recuando, a junta do meio subindo e a ponta dobrando para dentro da mão.
   * release: o polegar estala para a frente, esticado, por onde estava a burquinha, e o dedo que a segurava abre.
   */
  pose(charge: number, release: number) {
    if (!charge && !release && this.wanted !== this.shown && this.built[this.wanted]) this.show(this.wanted);
    if (!this.shown) return; // a primeira ainda está sendo esculpida
    const armed = charge * (1 - release), b = this.built[this.shown]!; // se vierem juntos, o estalo desfaz a carga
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
