import * as THREE from 'three';

type V3 = THREE.Vector3;
export type Shape = { min: V3; max: V3; blend: number; dist(x: number, y: number, z: number): number };
/** Cada grupo é fundido internamente; entre grupos a fusão é mínima, para preservar o vinco entre dedos. */
export type Group = { name: string; join: number; shapes: Shape[] };

/** Cone arredondado: falange com raios diferentes nas pontas. */
export function bone(a: V3, b: V3, ra: number, rb: number, blend: number): Shape {
  const bx = b.x - a.x, by = b.y - a.y, bz = b.z - a.z, l2 = bx * bx + by * by + bz * bz, r = Math.max(ra, rb);
  const rr = ra - rb, a2 = l2 - rr * rr, il2 = 1 / l2;
  return {
    blend, min: a.clone().min(b).subScalar(r), max: a.clone().max(b).addScalar(r),
    dist(x, y, z) {
      const px = x - a.x, py = y - a.y, pz = z - a.z, h = px * bx + py * by + pz * bz, g = h - l2;
      const qx = px * l2 - bx * h, qy = py * l2 - by * h, qz = pz * l2 - bz * h;
      const x2 = qx * qx + qy * qy + qz * qz, y2 = h * h * l2, z2 = g * g * l2;
      const k = Math.sign(rr) * rr * rr * x2;
      if (Math.sign(g) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - rb;
      if (Math.sign(h) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - ra;
      return (Math.sqrt(x2 * a2 * il2) + h * rr) * il2 - ra;
    },
  };
}
export function blob(center: V3, radii: [number, number, number], blend: number, axis = new THREE.Vector3(1, 0, 0), up = new THREE.Vector3(0, 1, 0)): Shape {
  const a = axis.clone().normalize(), b = up.clone().addScaledVector(a, -up.dot(a)).normalize(), c = new THREE.Vector3().crossVectors(a, b);
  const ext = new THREE.Vector3(...(['x', 'y', 'z'] as const).map(k => Math.hypot(a[k] * radii[0], b[k] * radii[1], c[k] * radii[2])) as [number, number, number]);
  const [r0, r1, r2] = radii;
  return {
    blend, min: center.clone().sub(ext), max: center.clone().add(ext),
    dist(x, y, z) {
      const dx = x - center.x, dy = y - center.y, dz = z - center.z;
      const u = (dx * a.x + dy * a.y + dz * a.z) / r0, v = (dx * b.x + dy * b.y + dz * b.z) / r1, w = (dx * c.x + dy * c.y + dz * c.z) / r2;
      const k0 = Math.sqrt(u * u + v * v + w * w), k1 = Math.hypot(u / r0, v / r1, w / r2);
      return k1 < 1e-9 ? -Math.min(r0, r1, r2) : k0 * (k0 - 1) / k1;
    },
  };
}
/** Perfil de um membro: posição ao longo do eixo (0 a 1) e meia-espessura em cm para os lados, para a palma e para as costas. */
export type Knot = [t: number, side: number, palm: number, back: number];
const ROWS = 48;
/**
 * Falange, metacarpo ou antebraço: eixo de `a` a `b`, seção achatada e espessuras que mudam ao longo do comprimento, com tampas arredondadas.
 * `palm` aponta para o lado da polpa. É o que separa um dedo (junta larga, meio fino, polpa cheia, costas planas) de uma salsicha.
 */
export function limb(a: V3, b: V3, palm: V3, profile: Knot[], blend: number, cap = [1, 1]): Shape {
  const axis = b.clone().sub(a), l = axis.length(); axis.divideScalar(l); const p = palm.clone().addScaledVector(axis, -palm.dot(axis)).normalize(), table = new Float32Array((ROWS + 2) * 3); let most = 0;
  for (let i = 0; i <= ROWS + 1; i++) {
    const t = Math.min(1, i / ROWS); let n = 0; while (n < profile.length - 2 && profile[n + 1][0] <= t) n++;
    const [k0, k1] = [profile[n], profile[n + 1]], s = (t - k0[0]) / (k1[0] - k0[0]), before = profile[n - 1] ?? k0, after = profile[n + 2] ?? k1, w = k1[0] - k0[0];
    for (let c = 1; c < 4; c++) { // Hermite com inclinação contida, para não ondular entre os nós
      const d = (k1[c] - k0[c]) / w, slope = (u: Knot, v: Knot, e: number) => e * d <= 0 ? 0 : Math.sign(d) * Math.min(3 * Math.abs(d), 3 * Math.abs(e), Math.abs((v[c] - u[c]) / (v[0] - u[0])));
      const m0 = (n ? slope(before, k1, (k0[c] - before[c]) / (k0[0] - before[0])) : 0) * w, m1 = (profile[n + 2] ? slope(k0, after, (after[c] - k1[c]) / (after[0] - k1[0])) : 0) * w, s2 = s * s, s3 = s2 * s;
      const v = (2 * s3 - 3 * s2 + 1) * k0[c] + (s3 - 2 * s2 + s) * m0 + (3 * s2 - 2 * s3) * k1[c] + (s3 - s2) * m1; table[i * 3 + c - 1] = v; most = Math.max(most, v);
    }
  }
  const { x: ax, y: ay, z: az } = a, { x: ux, y: uy, z: uz } = axis, { x: px, y: py, z: pz } = p, k = ROWS / l, mean = (r: number) => (table[r] * 2 + table[r + 1] + table[r + 2]) / 4, caps = [mean(0) * cap[0], mean(ROWS * 3) * cap[1]], r = Math.max(most, ...caps);
  return {
    blend, min: a.clone().min(b).subScalar(r), max: a.clone().max(b).addScalar(r),
    dist(x, y, z) {
      x -= ax; y -= ay; z -= az; const h = x * ux + y * uy + z * uz, u = h < 0 ? 0 : h > l ? l : h, over = h - u;
      const f = u * k, i = f | 0, e = f - i, o = i * 3, side = table[o] + (table[o + 3] - table[o]) * e;
      const q2 = x * x + y * y + z * z - h * h, d = x * px + y * py + z * pz; // afastamento do eixo e altura para o lado da palma
      const n = d > 0 ? o + 1 : o + 2, flat = table[n] + (table[n + 3] - table[n]) * e, all = q2 + over * over;
      if (all < 1e-8) return -Math.min(side, flat);
      const c = d * d / all, w = over * over / all, r = side + (flat - side) * c + (caps[over > 0 ? 1 : 0] - side) * w;
      return Math.sqrt(all) - r;
    },
  };
}
const union = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * h * k / 6;
};
const FAR = 9;
export function groupDistance(g: Group, x: number, y: number, z: number) {
  let d = FAR;
  for (const s of g.shapes) d = union(d, s.dist(x, y, z), s.blend);
  return d;
}
export function distance(groups: Group[], p: V3) {
  let d = FAR;
  for (const g of groups) d = union(d, groupDistance(g, p.x, p.y, p.z), g.join);
  return d;
}
/** Primeiro ponto da superfície ao longo de um raio (null se não houver). */
export function trace(groups: Group[], origin: V3, dir: V3, from: number, to: number) {
  const p = new THREE.Vector3(), d = dir.clone().normalize();
  let t = from;
  for (let i = 0; i < 220 && t < to; i++) {
    const h = distance(groups, p.copy(origin).addScaledVector(d, t));
    if (h < .002) return p.clone();
    t += Math.max(.004, h * .7);
  }
  return null;
}

/** Surface nets: uma malha contínua, com vértices reprojetados na superfície exata. */
export function polygonize(groups: Group[], step: number) {
  const min = new THREE.Vector3(Infinity, Infinity, Infinity), max = min.clone().negate();
  for (const g of groups) for (const s of g.shapes) { min.min(s.min); max.max(s.max); }
  min.subScalar(step * 4); max.addScalar(step * 4);
  const nx = Math.ceil((max.x - min.x) / step) + 1, ny = Math.ceil((max.y - min.y) / step) + 1, nz = Math.ceil((max.z - min.z) / step) + 1;
  const plane = nx * ny, grid = new Float32Array(plane * nz).fill(FAR), local = new Float32Array(grid.length);
  const clip = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  for (const g of groups) {
    const lo = new THREE.Vector3(Infinity, Infinity, Infinity), hi = lo.clone().negate();
    for (const s of g.shapes) { lo.min(s.min); hi.max(s.max); }
    const range = (a: V3, b: V3, pad: number) => [
      clip(Math.floor((a.x - pad - min.x) / step), 0, nx - 1), clip(Math.ceil((b.x + pad - min.x) / step), 0, nx - 1),
      clip(Math.floor((a.y - pad - min.y) / step), 0, ny - 1), clip(Math.ceil((b.y + pad - min.y) / step), 0, ny - 1),
      clip(Math.floor((a.z - pad - min.z) / step), 0, nz - 1), clip(Math.ceil((b.z + pad - min.z) / step), 0, nz - 1)];
    const G = range(lo, hi, 1.0);
    for (let k = G[4]; k <= G[5]; k++) for (let j = G[2]; j <= G[3]; j++) local.fill(FAR, k * plane + j * nx + G[0], k * plane + j * nx + G[1] + 1);
    for (const s of g.shapes) {
      const R = range(s.min, s.max, Math.max(.45, s.blend));
      for (let k = R[4]; k <= R[5]; k++) for (let j = R[2]; j <= R[3]; j++) for (let i = R[0], q = k * plane + j * nx + i; i <= R[1]; i++, q++)
        local[q] = union(local[q], s.dist(min.x + i * step, min.y + j * step, min.z + k * step), s.blend);
    }
    for (let k = G[4]; k <= G[5]; k++) for (let j = G[2]; j <= G[3]; j++) for (let i = G[0], q = k * plane + j * nx + i; i <= G[1]; i++, q++)
      if (local[q] < 3) grid[q] = union(grid[q], local[q], g.join);
  }
  const cell = new Map<number, number>(), pos: number[] = [], index: number[] = [];
  const off = [0, 1, nx, nx + 1, plane, plane + 1, plane + nx, plane + nx + 1];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0, q = k * plane + j * nx; i < nx - 1; i++, q++) {
    let mask = 0;
    for (let c = 0; c < 8; c++) if (grid[q + off[c]] < 0) mask |= 1 << c;
    if (mask === 0 || mask === 255) continue;
    let x = 0, y = 0, z = 0, n = 0;
    for (const [a, b] of edges) {
      if (((mask >> a) & 1) === ((mask >> b) & 1)) continue;
      const va = grid[q + off[a]], vb = grid[q + off[b]], t = va / (va - vb);
      x += (a & 1) + ((b & 1) - (a & 1)) * t; y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++;
    }
    cell.set(q, pos.length / 3);
    pos.push(min.x + (i + x / n) * step, min.y + (j + y / n) * step, min.z + (k + z / n) * step);
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    const A = cell.get(a)!, B = cell.get(b)!, C = cell.get(c)!, D = cell.get(d)!;
    if (flip) index.push(A, C, B, A, D, C); else index.push(A, B, C, A, C, D);
  };
  for (const q of cell.keys()) {
    const inside = grid[q] < 0;
    if (inside !== grid[q + 1] < 0) quad(q, q - nx, q - nx - plane, q - plane, !inside);
    if (inside !== grid[q + nx] < 0) quad(q, q - plane, q - plane - 1, q - 1, !inside);
    if (inside !== grid[q + plane] < 0) quad(q, q - 1, q - 1 - nx, q - nx, !inside);
  }
  const at = (x: number, y: number, z: number) => {
    const u = (x - min.x) / step, v = (y - min.y) / step, w = (z - min.z) / step;
    const i = Math.floor(u), j = Math.floor(v), k = Math.floor(w), a = u - i, b = v - j, c = w - k, q = k * plane + j * nx + i;
    if (i < 0 || j < 0 || k < 0 || i >= nx - 1 || j >= ny - 1 || k >= nz - 1) return FAR;
    const l = (p: number) => (grid[p] * (1 - a) + grid[p + 1] * a) * (1 - b) + (grid[p + nx] * (1 - a) + grid[p + nx + 1] * a) * b;
    return l(q) * (1 - c) + l(q + plane) * c;
  };
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setIndex(index); geometry.computeVertexNormals();
  return { geometry, sample: at, min, max };
}
