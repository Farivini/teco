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
