import * as THREE from 'three';
import { at, project, rayAt, size, EYE } from './view.ts';
import { blob, bone, distance, groupDistance, polygonize, trace, type Group } from './sdf.ts';

/** Marco anatômico: pixel x, pixel y na referência, profundidade (cm) e raio (px). */
type Mark = [x: number, y: number, depth: number, radius: number];
const P = (m: Mark | [number, number, number]) => at(m[0], m[1], m[2]);
const R = (m: Mark) => size(m[3], m[2]);
const phalanx = (a: Mark, b: Mark, k: number) => bone(P(a), P(b), R(a), R(b), k);

export const MARBLE: Mark = [827, 577, 24.2, 27.5];
export const gripCenter = P(MARBLE);
export const shooterRadius = R(MARBLE);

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

/** Vincos desenhados sobre a vista de referência e projetados na pele. [largura cm, profundidade cm, escurecimento] */
type Crease = { on?: string; line: [number, number][]; width: number; depth: number; dark: number };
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
/** Unhas: cantos na imagem — base/topo, ponta/topo, ponta/base, base/base. */
type Nail = { finger: string; corners: [number, number][]; round: number };
const NAILS: Nail[] = [
  { finger: 'middle', corners: [[790, 598], [836, 598], [821, 638], [791, 632]], round: 3.2 },
  { finger: 'ring', corners: [[767, 666], [813, 671], [796, 711], [765, 700]], round: 3.2 },
  { finger: 'pinky', corners: [[723, 717], [758, 716], [745, 750], [721, 744]], round: 3.2 },
  { finger: 'index', corners: [[762, 549], [784, 528], [789, 543], [771, 566]], round: 2.4 },
];
/** Variações de cor da pele, também em coordenadas da referência: x, y, raio, [r,g,b], força. */
const FLUSH: [number, number, number, [number, number, number], number][] = [
  [838, 622, 34, [1.10, .74, .62], .8], [812, 696, 34, [1.10, .74, .62], .8], [766, 746, 30, [1.10, .74, .62], .8], [800, 545, 28, [1.08, .80, .68], .6],
  [765, 640, 40, [1.03, .84, .76], .4], [735, 705, 40, [1.03, .84, .76], .4], [858, 800, 60, [1.05, .86, .82], .7], [835, 870, 55, [1.03, .84, .78], .5],
  [960, 610, 70, [.96, .93, .93], .5], [1110, 800, 150, [1.03, 1.04, 1.0], .6], [800, 790, 40, [1.06, 1.02, .98], .5],
];

const FAR_GAP = 9;
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function nailMesh(groups: Group[], nail: Nail) {
  const only = groups.filter(g => g.name === nail.finger), eye = new THREE.Vector3(0, EYE, 0);
  const pos: number[] = [], param: number[] = [], index: number[] = [], N = 26, rim: THREE.Vector3[] = [];
  const mid = new THREE.Vector3();
  const spot = (u: number, v: number) => {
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
  for (let i = 0; i < M; i++) { const a = i / M * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), m = Math.max(Math.abs(c), Math.abs(s)); const [u, v] = shape(c / m, s / m); rim.push(spot(u, v)); }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('nailUV', new THREE.Float32BufferAttribute(param, 2));
  geometry.setIndex(index); geometry.computeVertexNormals();
  // garante a face voltada para fora
  const n0 = new THREE.Vector3().fromBufferAttribute(geometry.getAttribute('normal'), Math.floor((N + 1) ** 2 / 2));
  if (n0.dot(normal) < 0) { for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]]; geometry.setIndex(index); geometry.computeVertexNormals(); }
  return { geometry, rim };
}

export function buildHandGeometry(step = .14) {
  const groups = handGroups(), eye = new THREE.Vector3(0, EYE, 0);
  const { geometry, sample } = polygonize(groups, step);
  const position = geometry.getAttribute('position') as THREE.BufferAttribute, normal = geometry.getAttribute('normal') as THREE.BufferAttribute, count = position.count;
  const nails = NAILS.map(n => ({ finger: n.finger, ...nailMesh(groups, n) }));
  // Vincos: polilinhas 3D
  type Seg = { a: THREE.Vector3; b: THREE.Vector3; width: number; depth: number; dark: number; fade: [number, number] };
  const segments: Seg[] = [];
  for (const c of CREASES) {
    const set = c.on ? groups.filter(g => g.name === c.on) : groups;
    const pts: THREE.Vector3[] = [], curve = new THREE.CatmullRomCurve3(c.line.map(([x, y]) => new THREE.Vector3(x, y, 0)));
    for (const q of curve.getPoints(c.line.length * 4)) { const hit = trace(set, eye, rayAt(q.x, q.y), 10, 40); if (hit) pts.push(hit); }
    for (let i = 1; i < pts.length; i++) { const t = (i - .5) / pts.length, f = Math.min(1, Math.min(t, 1 - t) * 5 + .15); if (pts[i].distanceTo(pts[i - 1]) < 1.2) segments.push({ a: pts[i - 1], b: pts[i], width: c.width, depth: c.depth * f, dark: c.dark * f, fade: [0, 1] }); }
  }
  for (const n of nails) for (let i = 0; i < n.rim.length; i++) segments.push({ a: n.rim[i], b: n.rim[(i + 1) % n.rim.length], width: .062, depth: .05, dark: n.finger === 'index' ? .16 : .34, fade: [0, 1] });
  const ao = new Float32Array(count), groove = new Float32Array(count), tint = new Float32Array(count * 3), p = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Vector3(), ab = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    p.fromBufferAttribute(position, i); n.fromBufferAttribute(normal, i);
    const d0 = distance(groups, p); p.addScaledVector(n, -d0);
    let shade = 1;
    for (const [d, w] of [[.18, .20], [.45, .30], [1.0, .32], [1.9, .30]]) {
      q.copy(p).addScaledVector(n, d);
      const near = Math.min(d, Math.max(0, sample(q.x, q.y, q.z)), Math.max(0, q.y) + .15);
      shade *= 1 - w * (1 - near / d);
    }
    ao[i] = shade;
    let sink = 0, dark = 0;
    { // encontro entre dedos e palma: linha escura de contato
      let first = FAR_GAP, second = FAR_GAP;
      for (const g of groups) { const d = groupDistance(g, p.x, p.y, p.z); if (d < first) { second = first; first = d; } else if (d < second) second = d; }
      dark = .97 * smooth(.62, .05, second);
    }
    for (const s of segments) {
      const reach = s.width * 3;
      if (Math.abs(p.x - s.a.x) > reach + .5 || Math.abs(p.y - s.a.y) > reach + .5 || Math.abs(p.z - s.a.z) > reach + .7) continue;
      ab.copy(s.b).sub(s.a); q.copy(p).sub(s.a);
      const t = Math.max(0, Math.min(1, q.dot(ab) / ab.lengthSq())), l = q.addScaledVector(ab, -t).length() / s.width, g = Math.exp(-l * l);
      sink = Math.max(sink, s.depth * g); dark = Math.max(dark, s.dark * g);
    }
    p.addScaledVector(n, -sink); groove[i] = dark; position.setXYZ(i, p.x, p.y, p.z);
    const view = project(p), front = smooth(-.1, .35, n.dot(q.copy(eye).sub(p).normalize()));
    let r = 1, g = 1, b = 1;
    for (const [x, y, rad, c, k] of FLUSH) { const w = k * front * Math.exp(-((view.x - x) ** 2 + (view.y - y) ** 2) / (rad * rad)); r *= 1 + (c[0] - 1) * w; g *= 1 + (c[1] - 1) * w; b *= 1 + (c[2] - 1) * w; }
    // concha escura entre as pontas dos dedos e a palma
    const hollow = smooth(19.6, 20.6, view.depth) * Math.exp(-(((view.x - 812) / 44) ** 4 + ((view.y - 690) / 78) ** 4));
    r *= 1 - .74 * hollow; g *= 1 - .86 * hollow; b *= 1 - .90 * hollow;
    tint.set([r, g, b], i * 3);
  }
  geometry.computeVertexNormals();
  geometry.setAttribute('skinAO', new THREE.BufferAttribute(ao, 1));
  geometry.setAttribute('groove', new THREE.BufferAttribute(groove, 1));
  geometry.setAttribute('tint', new THREE.BufferAttribute(tint, 3));
  weights(geometry, groups);
  for (const nail of nails) weights(nail.geometry, groups, nail.finger);
  geometry.computeBoundingBox();
  return { geometry, nails, groups };
}

const thumbPivot = P(THUMB[0]), indexPivot = P(FINGERS.index[1]);
/** Ossos animados: 0 = mão, 1 = polegar, 2 = indicador. */
function weights(geometry: THREE.BufferGeometry, groups: Group[], fixed?: string) {
  const pos = geometry.getAttribute('position'), index = new Uint16Array(pos.count * 4), weight = new Float32Array(pos.count * 4);
  const by = Object.fromEntries(groups.map(g => [g.name, g])), palm = by.palm, tip = P(THUMB[2]), axis = tip.clone().sub(thumbPivot), indexTip = P(FINGERS.index[3]), iaxis = indexTip.clone().sub(indexPivot);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const along = ((x - thumbPivot.x) * axis.x + (y - thumbPivot.y) * axis.y + (z - thumbPivot.z) * axis.z) / axis.lengthSq();
    const ialong = ((x - indexPivot.x) * iaxis.x + (y - indexPivot.y) * iaxis.y + (z - indexPivot.z) * iaxis.z) / iaxis.lengthSq();
    let t = 0, f = 0;
    if (fixed) f = fixed === 'index' ? smooth(-.1, .5, ialong) : 0;
    else {
      const dt = groupDistance(by.thumb, x, y, z), dp = groupDistance(palm, x, y, z), di = groupDistance(by.index, x, y, z), dm = Math.min(groupDistance(by.middle, x, y, z), dp);
      t = smooth(.15, .62, along) * smooth(-.12, .25, dp - dt);
      f = smooth(-.1, .5, ialong) * smooth(-.05, .12, dm - di);
    }
    const s = Math.max(1, t + f);
    index.set([0, 1, 2, 0], i * 4); weight.set([Math.max(0, 1 - t - f), t / s, f / s, 0], i * 4);
  }
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4)); geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
}

export class StreetHand {
  readonly root = new THREE.Group();
  readonly skin: THREE.SkinnedMesh;
  readonly nails: THREE.SkinnedMesh[] = [];
  readonly thumb = new THREE.Bone();
  readonly index = new THREE.Bone();
  constructor(skin: THREE.Material, nail: THREE.Material, step = .14) {
    const built = buildHandGeometry(step), base = new THREE.Bone();
    this.thumb.position.copy(thumbPivot); this.index.position.copy(indexPivot); base.add(this.thumb, this.index);
    this.skin = new THREE.SkinnedMesh(built.geometry, skin);
    this.skin.add(base); this.skin.bind(new THREE.Skeleton([base, this.thumb, this.index]));
    this.skin.receiveShadow = true; this.skin.frustumCulled = false; this.root.add(this.skin);
    // Quem faz a sombra é uma cópia com poucos triângulos, que não aparece na imagem: a sombra é refeita a cada quadro.
    const rough = polygonize(built.groups, .34).geometry; weights(rough, built.groups);
    const caster = new THREE.SkinnedMesh(rough, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); caster.bind(this.skin.skeleton, this.skin.bindMatrix); caster.castShadow = true; caster.frustumCulled = false; this.root.add(caster);
    for (const n of built.nails) {
      const mesh = new THREE.SkinnedMesh(n.geometry, nail);
      mesh.bind(this.skin.skeleton, this.skin.bindMatrix); mesh.receiveShadow = true; mesh.frustumCulled = false; this.root.add(mesh); this.nails.push(mesh);
    }
  }
  /** charge: polegar comprime a burquinha; release: polegar estala para a frente e o indicador abre. */
  pose(charge: number, release: number) {
    this.thumb.rotation.set(0, .16 * charge - .62 * release, -.05 * charge + .10 * release);
    this.index.rotation.set(-.30 * release, .22 * release + .02 * charge, .12 * release);
  }
}
