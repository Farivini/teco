import * as THREE from 'three';
import { at, project, rayAt, size, EYE } from './view.ts';
import { blob, bone, distance, groupDistance, polygonize, trace, type Group, type Shape } from './sdf.ts';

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
type Nail = { finger: string; corners: [number, number][]; round: number; back?: { centre: THREE.Vector3; along: THREE.Vector3; out: THREE.Vector3; half: [number, number] } };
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
/** Oclusão: distância (cm) e peso de cada amostra. */
const OCCLUSION = [[.18, .20], [.45, .30], [1.0, .32], [1.9, .30]];
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function nailMesh(groups: Group[], nail: Nail) {
  const only = groups.filter(g => g.name === nail.finger), eye = new THREE.Vector3(0, EYE, 0);
  const pos: number[] = [], param: number[] = [], index: number[] = [], N = 26, rim: THREE.Vector3[] = [];
  const mid = new THREE.Vector3();
  const spot = (u: number, v: number) => {
    if (nail.back) { // costas do polegar: não se vê da câmera de referência, então é traçada de fora para dentro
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
  const nails = [...NAILS, thumbNail()].map(n => ({ finger: n.finger, ...nailMesh(groups, n) }));
  // Vincos: polilinhas 3D
  type Seg = { a: THREE.Vector3; b: THREE.Vector3; width: number; depth: number; dark: number; fade: [number, number] };
  const segments: Seg[] = [];
  for (const c of CREASES) {
    const set = c.on ? groups.filter(g => g.name === c.on) : groups;
    const pts: THREE.Vector3[] = [], curve = new THREE.CatmullRomCurve3(c.line.map(([x, y]) => new THREE.Vector3(x, y, 0)));
    for (const q of curve.getPoints(c.line.length * 4)) { const hit = trace(set, eye, rayAt(q.x, q.y), 10, 40); if (hit) pts.push(hit); }
    for (let i = 1; i < pts.length; i++) { const t = (i - .5) / pts.length, f = Math.min(1, Math.min(t, 1 - t) * 5 + .15); if (pts[i].distanceTo(pts[i - 1]) < 1.2) segments.push({ a: pts[i - 1], b: pts[i], width: c.width, depth: c.depth * f, dark: c.dark * f, fade: [0, 1] }); }
  }
  for (const n of nails) for (let i = 0; i < n.rim.length; i++) segments.push({ a: n.rim[i], b: n.rim[(i + 1) % n.rim.length], width: .062, depth: .05, dark: n.finger === 'index' || n.finger === 'thumb' ? .16 : .34, fade: [0, 1] });
  const bounds = groups.map(g => g.shapes.reduce((b, s) => b.union(new THREE.Box3(s.min, s.max)), new THREE.Box3())); // grupo além de .62 cm não marca contato
  // os riscos em lotes com caixa, para não testar todos em cada vértice
  const lines = Array.from({ length: Math.ceil(segments.length / 12) }, (_, i) => { const list = segments.slice(i * 12, i * 12 + 12), box = new THREE.Box3(); for (const s of list) box.expandByPoint(s.a); return { list, box: box.expandByScalar(Math.max(...list.map(s => s.width)) * 3 + .7) }; });
  const ao = new Float32Array(count), groove = new Float32Array(count), tint = new Float32Array(count * 3), p = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Vector3(), ab = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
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
      dark = .97 * smooth(.62, .05, second);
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
  const rough = polygonize(groups, .34).geometry; weights(rough, groups); correct(rough, groups);
  weights(geometry, groups);
  correct(geometry, groups, rough);
  for (const nail of nails) weights(nail.geometry, groups, nail.finger);
  seat(nails[NAILS.length].geometry, groups);
  geometry.computeBoundingBox();
  return { geometry, nails, rough };
}

/**
 * Poses do teco. No repouso (o que Vinicius aprovou) nada muda; as outras duas são o fim da carga e o fim do estalo.
 * Junta da base, direção da falange, direção da ponta (cm, no espaço da mão), giro em torno do próprio eixo e recuo da base do polegar.
 */
type Vec = [number, number, number];
type Pose = { base: Vec; reach: number; first: Vec; tip: Vec; roll: [number, number]; heel: Vec; index: Vec; pad: number; web: number };
const V = (v: Vec) => new THREE.Vector3(...v);
const JOINTS = THUMB.map(P), HOOK = P(FINGERS.index[2]), HOOK_TIP = P(FINGERS.index[3]).sub(HOOK);
const ARMED: Pose = { base: [4.60, 5.95, -18.85], reach: 3.12, first: [-2.90, .92, -.55], tip: [-.92, -1.45, .48], roll: [-.05, -.25], heel: [.12, .10, .35], index: [.38, 1.64, .63], pad: 1.06, web: 0 };
const SNAPPED: Pose = { base: [4.40, 5.60, -19.35], reach: 3.25, first: [-2.10, -.10, -2.05], tip: [-1.05, .12, -1.35], roll: [-.45, -1.05], heel: [-.05, 0, -.20], index: [.10, 1.75, -.30], pad: 1.16, web: 1 };
/** Ossos animados: 0 = mão, 1 = ponta do polegar, 2 = ponta do indicador, 3 = falange da base do polegar. */
type Turn = { at: THREE.Vector3; turn: THREE.Quaternion };
type Rig = { first: Turn; tip: Turn; index: Turn };
/** Rotação mínima de `from` para `to`, com giro em torno do próprio eixo. */
const aim = (from: THREE.Vector3, to: THREE.Vector3, roll: number) => { const t = to.clone().normalize(); return new THREE.Quaternion().setFromAxisAngle(t, roll).multiply(new THREE.Quaternion().setFromUnitVectors(from.clone().normalize(), t)); };
function rigOf(p: Pose): Rig {
  const first = aim(JOINTS[1].clone().sub(JOINTS[0]), V(p.first), p.roll[0]), tip = aim(JOINTS[2].clone().sub(JOINTS[1]), V(p.tip), p.roll[1]), back = first.clone().invert();
  return { first: { at: V(p.base), turn: first }, tip: { at: V(p.first).setLength(p.reach).applyQuaternion(back), turn: back.multiply(tip) }, index: { at: HOOK, turn: aim(HOOK_TIP, V(p.index), 0) } };
}
const RIGS = [ARMED, SNAPPED].map(rigOf), LINK = JOINTS[1].clone().sub(JOINTS[0]), REST: Rig = { first: { at: JOINTS[0], turn: new THREE.Quaternion() }, tip: { at: LINK, turn: new THREE.Quaternion() }, index: { at: HOOK, turn: new THREE.Quaternion() } };
/** Fração `t` do caminho entre o repouso e a pose. */
const partly = (rig: Rig, t: number) => Object.fromEntries((['first', 'tip', 'index'] as const).map(k => [k, { at: REST[k].at.clone().lerp(rig[k].at, t), turn: new THREE.Quaternion().slerp(rig[k].turn, t) }])) as Rig;
/** Matriz de cada osso (do repouso para a pose), na ordem dos índices de pele. */
function matrices(rig: Rig) {
  const one = new THREE.Vector3(1, 1, 1), m = (t: Turn) => new THREE.Matrix4().compose(t.at, t.turn, one), back = (v: THREE.Vector3) => new THREE.Matrix4().makeTranslation(-v.x, -v.y, -v.z), first = m(rig.first);
  return [new THREE.Matrix4(), first.clone().multiply(m(rig.tip)).multiply(back(JOINTS[1])), m(rig.index).multiply(back(HOOK)), first.clone().multiply(back(JOINTS[0]))];
}
/** Pele entre o polegar e a palma: começa dentro da mão e só aparece quando o polegar abre. */
const WEB = [V([3.0, 4.6, -19.0]), V([2.2, 5.0, -20.5]), V([1.7, 2.9, -18.8]), V([1.35, 3.1, -20.4])];
/** A mesma anatomia com o polegar e a ponta do indicador na pose: é a superfície que a pele deve seguir. */
function posedGroups(bones: THREE.Matrix4[], pose: Pose, t: number, palm: Group, index: Group): Group[] {
  const heel = V(pose.heel).multiplyScalar(t), [from, to] = [0, 2].map(i => WEB[i].clone().lerp(WEB[i + 1], t * pose.web));
  const a = JOINTS[0].clone().applyMatrix4(bones[3]), b = JOINTS[1].clone().applyMatrix4(bones[1]), c = JOINTS[2].clone().applyMatrix4(bones[1]), inverse = bones[2].clone().invert(), q = new THREE.Vector3();
  const shifted = (s: Shape, by: THREE.Vector3): Shape => ({ ...s, min: s.min.clone().add(by), max: s.max.clone().add(by), dist: (x, y, z) => s.dist(x - by.x, y - by.y, z - by.z) });
  const bent = (s: Shape): Shape => { const box = new THREE.Box3(s.min, s.max).applyMatrix4(bones[2]); return { ...s, min: box.min, max: box.max, dist: (x, y, z) => { q.set(x, y, z).applyMatrix4(inverse); return s.dist(q.x, q.y, q.z); } }; };
  return [
    { ...palm, shapes: [...palm.shapes.map((s, i) => i === 3 ? shifted(s, heel) : s), bone(from, to, .95, .9, 1.0)] },
    { name: 'thumb', join: .5, shapes: [bone(a, b, R(THUMB[0]), R(THUMB[1]), .6), bone(b, c, R(THUMB[1]), R(THUMB[2]) * (1 + (pose.pad - 1) * t), .35)] },
    { ...index, shapes: index.shapes.map((s, i) => i > 1 ? bent(s) : s) },
  ];
}

/** Vizinhança que o polegar e a ponta do indicador alcançam. */
const REACH = new THREE.Box3(new THREE.Vector3(-3.6, 2.6, -25), new THREE.Vector3(6.6, 9, -15.5));

function weights(geometry: THREE.BufferGeometry, groups: Group[], fixed?: string) {
  const pos = geometry.getAttribute('position'), index = new Uint16Array(pos.count * 4), weight = new Float32Array(pos.count * 4);
  const by = Object.fromEntries(groups.map(g => [g.name, g])), [root, mid, end] = JOINTS, first = mid.clone().sub(root), last = end.clone().sub(mid), p = new THREE.Vector3();
  const along = (from: THREE.Vector3, axis: THREE.Vector3) => ((p.x - from.x) * axis.x + (p.y - from.y) * axis.y + (p.z - from.z) * axis.z) / axis.lengthSq();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i); const { x, y, z } = p;
    let tip = 0, thumb = 0, hook = 0;
    if (fixed) { tip = fixed === 'thumb' ? 1 : 0; hook = fixed === 'index' ? 1 : 0; }
    else if (REACH.containsPoint(p)) {
      const a = along(root, first), b = along(mid, last), i1 = along(HOOK, HOOK_TIP);
      if (a > 0) { // perto da raiz a pele da palma acompanha aos poucos; na ponta, só o próprio dedo
        const dt = groupDistance(by.thumb, x, y, z), dp = groupDistance(by.palm, x, y, z), others = Math.min(groupDistance(by.index, x, y, z), groupDistance(by.middle, x, y, z));
        const own = smooth(-(1.5 - 1.2 * smooth(-.6, .3, b)), .12, dp - dt) * smooth(0, .15, others - dt) * smooth(.0, .65, a), bend = smooth(-.45, .40, b);
        tip = own * bend; thumb = own * (1 - bend);
      }
      if (i1 > 0) hook = smooth(.12, .60, i1) * smooth(-.02, .12, Math.min(groupDistance(by.middle, x, y, z), groupDistance(by.palm, x, y, z)) - groupDistance(by.index, x, y, z)) * (1 - tip - thumb);
    }
    index.set([0, 1, 2, 3], i * 4); weight.set([Math.max(0, 1 - tip - thumb - hook), tip, hook, thumb], i * 4);
  }
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4)); geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
}

const joined = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * h * k / 6; };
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
function correct(geometry: THREE.BufferGeometry, groups: Group[], guide?: THREE.BufferGeometry) {
  const pos = geometry.getAttribute('position') as THREE.BufferAttribute, nor = geometry.getAttribute('normal') as THREE.BufferAttribute, w = geometry.getAttribute('skinWeight'), n = pos.count, tri = geometry.index!.array;
  const by = Object.fromEntries(groups.map(g => [g.name, g])), positions: THREE.BufferAttribute[] = [], normals: THREE.BufferAttribute[] = [], flex = new Float32Array(n * 4), steps = guide ? 1 : STEPS;
  const p = new THREE.Vector3(), q = new THREE.Vector3(), g = new THREE.Vector3(), skin = new THREE.Matrix4(), inverse = new THREE.Matrix4();
  const near = (g: Group): Group => ({ ...g, shapes: g.shapes.filter(s => REACH.intersectsBox(new THREE.Box3(s.min, s.max).expandByScalar(s.blend))) }), palm = { ...by.palm, shapes: by.palm.shapes }, middle = near(by.middle), base = [near(palm), by.thumb, by.index, middle];
  // participam só os vértices ao alcance; `free` diz quanto cada um pode escorregar sobre a superfície
  const active: number[] = [], rest = new Float32Array(n), free = new Float32Array(n), away = new Float32Array(n * 3), keep = new Float32Array(n), touched = new Uint8Array(n), last = JOINTS[2].clone().sub(JOINTS[1]);
  for (let i = 0; i < n; i++) {
    p.fromBufferAttribute(pos, i); if (!REACH.containsPoint(p)) continue;
    const d = field(base, p); if (Math.abs(d) > .16) continue; // é de outro dedo
    const [dp, dt, di, dm] = base.map(g => groupDistance(g, p.x, p.y, p.z)), b = q.copy(p).sub(JOINTS[1]).dot(last) / last.lengthSq();
    free[i] = Math.max(dt < dp ? Math.max(1 - smooth(-.1, .45, b), 1 - smooth(.25, .9, dp - dt)) : 1 - smooth(.5, 1.5, dt), p.y > HOOK.y ? (1 - smooth(.2, .8, Math.abs(di - dm))) * (1 - smooth(.5, .9, q.copy(p).sub(HOOK).dot(HOOK_TIP) / HOOK_TIP.lengthSq())) : 0);
    if (w.getX(i) > .999 && !free[i] && palm.shapes[3].dist(p.x, p.y, p.z) > .8) continue; // nada se move aqui
    keep[i] = smooth(.15, .7, Math.abs(dp - dt)); rest[i] = d; active.push(i); touched[i] = 1; nor.array.slice(i * 3, i * 3 + 3).forEach((c, j) => { away[i * 3 + j] = c; });
  }
  const local: number[] = []; for (let t = 0; t < tri.length; t += 3) if (free[tri[t]] || free[tri[t + 1]] || free[tri[t + 2]]) local.push(tri[t], tri[t + 1], tri[t + 2]);
  const sliding = active.filter(i => free[i]), sum = new Float32Array(n * 3), count = new Uint8Array(n), own = new Float32Array(n * 3), turnedOwn = new Float32Array(n * 3);
  const mean = (from: ArrayLike<number>) => {
    sum.fill(0); count.fill(0);
    for (let t = 0; t < local.length; t += 3) for (let j = 0; j < 3; j++) { const a = local[t + j] * 3, b = local[t + (j + 1) % 3] * 3; sum[a] += from[b]; sum[a + 1] += from[b + 1]; sum[a + 2] += from[b + 2]; count[a / 3]++; }
  };
  mean(pos.array); for (const i of sliding) for (let c = i * 3; c < i * 3 + 3; c++) own[c] = (sum[c] / count[i] - pos.array[c]) * keep[i]; // forma original da malha em volta de cada vértice
  const seen: number[][] = [], hint = guide && follow(guide, geometry, active, groups);
  RIGS.forEach((rig, k) => {
    const moved = new Float32Array(pos.array); if (hint) for (const i of active) hint(i, guide!.morphAttributes.position![k].array, 3, moved);
    let world: THREE.Matrix4[] = [], target = base;
    const blend = (i: number) => { const e = skin.elements.fill(0); for (let b = 0; b < 4; b++) { const f = w.getComponent(i, b); if (f) for (let j = 0; j < 16; j++) e[j] += world[b].elements[j] * f; } return skin; };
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
      world = matrices(partly(rig, step / steps)); const [a, b, c] = posedGroups(world, [ARMED, SNAPPED][k], step / steps, palm, by.index); target = [near(a), b, c, middle];
      for (const i of active) {
        if (w.getX(i) < 1) p.fromArray(moved, i * 3).applyMatrix4(blend(i)).toArray(moved, i * 3);
        settle(i, 2); if (free[i]) { p.fromArray(own, i * 3); if (w.getX(i) < 1) { const l = p.length(); p.transformDirection(blend(i)).multiplyScalar(l); } p.toArray(turnedOwn, i * 3); }
      }
      for (let round = 1; round <= (guide ? POLISH : ROUNDS); round++) {
        mean(moved);
        for (const i of sliding) if (count[i]) for (let c = i * 3; c < i * 3 + 3; c++) moved[c] += (sum[c] / count[i] - moved[c] - turnedOwn[c]) * free[i] * .6;
        if (round % (guide ? 12 : 8) === 0) for (const i of sliding) settle(i, 2);
      }
    }
    for (const i of active) settle(i, 4);
    const posed = new THREE.BufferGeometry(); posed.setAttribute('position', new THREE.BufferAttribute(moved, 3)); posed.setIndex(geometry.index); posed.computeVertexNormals();
    const turned = posed.getAttribute('normal'), dp = new Float32Array(n * 3), dn = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) if (touched[i]) {
      inverse.copy(blend(i)).invert(); p.fromArray(moved, i * 3).applyMatrix4(inverse).toArray(dp, i * 3); q.fromBufferAttribute(turned, i).transformDirection(inverse).toArray(dn, i * 3);
      for (let c = i * 3; c < i * 3 + 3; c++) { dp[c] -= pos.array[c]; dn[c] -= nor.array[c]; }
      if (guide) continue;
      const near = Math.min(1, 4 * Math.max(free[i], 1 - w.getX(i))); if (!near) continue;
      const look = (set: Group[]) => {
        let light = 1, first = FAR_GAP, second = FAR_GAP;
        for (const [d, f] of OCCLUSION) light *= 1 - f * (1 - Math.min(d, Math.max(0, field(set, q.copy(p).addScaledVector(g, d - rest[i])))) / d);
        for (const s of set) { const d = groupDistance(s, p.x, p.y, p.z); if (d < first) { second = first; first = d; } else if (d < second) second = d; }
        return [light, .97 * smooth(.62, .05, second)];
      };
      p.fromBufferAttribute(pos, i); g.fromBufferAttribute(nor, i); const before = seen[i] ??= look(base);
      p.fromArray(moved, i * 3); g.fromBufferAttribute(turned, i); look(target).forEach((v, c) => { flex[i * 4 + k * 2 + c] = near * (v - before[c]); });
    }
    positions.push(new THREE.BufferAttribute(dp, 3)); normals.push(new THREE.BufferAttribute(dn, 3));
  });
  if (hint) for (const i of active) hint(i, guide!.getAttribute('flex').array, 4, flex);
  geometry.setAttribute('flex', new THREE.BufferAttribute(flex, 4));
  geometry.morphAttributes.position = positions; geometry.morphAttributes.normal = normals; geometry.morphTargetsRelative = true;
  // A caixa continua sendo a do repouso: a padrão somaria o maior desvio de qualquer vértice a todos. A mão nunca é descartada pela câmera.
  geometry.computeBoundingBox = () => { geometry.boundingBox = new THREE.Box3().setFromBufferAttribute(pos); };
}
/** Unha nas costas da ponta: no repouso fica virada para a burquinha, escondida; aparece quando o polegar estica. */
function thumbNail(): Nail {
  const along = JOINTS[2].clone().sub(JOINTS[1]).normalize(), out = JOINTS[1].clone().sub(JOINTS[0]); out.addScaledVector(along, -out.dot(along)).normalize();
  return { finger: 'thumb', corners: [], round: 3.2, back: { centre: JOINTS[2].clone().addScaledVector(along, -.12).addScaledVector(new THREE.Vector3().crossVectors(along, out), .2), along, out, half: [.54, .52] } };
}
/** Mantém a unha do polegar assentada quando a polpa engrossa na pose. */
function seat(geometry: THREE.BufferGeometry, groups: Group[]) {
  const pos = geometry.getAttribute('position'), nor = geometry.getAttribute('normal'), by = Object.fromEntries(groups.map(g => [g.name, g])), p = new THREE.Vector3(), q = new THREE.Vector3(), n = new THREE.Vector3();
  geometry.morphAttributes.position = RIGS.map((rig, k) => {
    const bones = matrices(rig), thumb = posedGroups(bones, [ARMED, SNAPPED][k], 1, by.palm, by.index)[1], d = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { p.fromBufferAttribute(pos, i); q.copy(p).applyMatrix4(bones[1]); n.fromBufferAttribute(nor, i).multiplyScalar(groupDistance(by.thumb, p.x, p.y, p.z) - groupDistance(thumb, q.x, q.y, q.z)).toArray(d, i * 3); }
    return new THREE.BufferAttribute(d, 3);
  });
  geometry.morphTargetsRelative = true;
}
const STEPS = 5, ROUNDS = 40, POLISH = 24;
/** Transporta os alvos da malha grossa para a fina: média dos vértices próximos, do mesmo lado da dobra e com a mesma orientação. */
function follow(guide: THREE.BufferGeometry, fine: THREE.BufferGeometry, active: number[], groups: Group[]) {
  const [gp, gn, fp, fn] = [guide.getAttribute('position'), guide.getAttribute('normal'), fine.getAttribute('position'), fine.getAttribute('normal')].map(a => a.array), size = .45, cells = new Map<number, number[]>();
  const thumb = groups.find(g => g.name === 'thumb')!, palm = groups.find(g => g.name === 'palm')!, side = (a: ArrayLike<number>, i: number) => Math.max(-.5, Math.min(.5, groupDistance(palm, a[i], a[i + 1], a[i + 2]) - groupDistance(thumb, a[i], a[i + 1], a[i + 2])));
  const key = (x: number, y: number, z: number) => (Math.floor(x / size) + 50) * 40000 + (Math.floor(y / size) + 50) * 200 + Math.floor(z / size) + 100, sides = new Float32Array(gp.length / 3), p = new THREE.Vector3();
  for (let i = 0; i < gp.length; i += 3) if (REACH.containsPoint(p.fromArray(gp, i))) { const k = key(p.x, p.y, p.z), list = cells.get(k); if (list) list.push(i); else cells.set(k, [i]); sides[i / 3] = side(gp, i); }
  const links = new Map<number, [number, number][]>();
  for (const v of active) {
    const i = v * 3, own = side(fp, i), found: [number, number][] = []; let total = 0;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) for (const j of cells.get(key(fp[i] + a * size, fp[i + 1] + b * size, fp[i + 2] + c * size)) ?? []) {
      const far = (gp[j] - fp[i]) ** 2 + (gp[j + 1] - fp[i + 1]) ** 2 + (gp[j + 2] - fp[i + 2]) ** 2, facing = Math.max(.05, gn[j] * fn[i] + gn[j + 1] * fn[i + 1] + gn[j + 2] * fn[i + 2]), f = Math.exp(-far * 14 - 12 * (sides[j / 3] - own) ** 2) * facing * facing;
      if (far < size * size) { found.push([j / 3, f]); total += f; }
    }
    links.set(v, found.map(([j, f]) => [j, f / total]));
  }
  return (v: number, from: ArrayLike<number>, wide: number, out: Float32Array) => { for (const [j, f] of links.get(v)!) for (let c = 0; c < wide; c++) out[v * wide + c] += from[j * wide + c] * f; };
}

export class StreetHand {
  readonly root = new THREE.Group();
  readonly skin: THREE.SkinnedMesh;
  /** Unhas dos dedos que se veem no repouso; a do polegar vai à parte. */
  readonly nails: THREE.SkinnedMesh[] = [];
  readonly thumbNail: THREE.SkinnedMesh;
  /** Polegar: `thumb` gira a falange da base e `thumbTip`, filho dele, dobra a junta do meio. */
  readonly thumb = new THREE.Bone();
  readonly thumbTip = new THREE.Bone();
  readonly index = new THREE.Bone();
  private readonly caster: THREE.SkinnedMesh;
  /** Quanto de cada pose final está aplicado: [carga, estalo]. */
  private readonly flex = { value: new THREE.Vector2() };
  constructor(skin: THREE.Material, nail: THREE.Material, step = .14) {
    const built = buildHandGeometry(step), base = new THREE.Bone();
    base.add(this.thumb, this.index); this.thumb.add(this.thumbTip); this.pose(0, 0);
    const compile = skin.onBeforeCompile; // a dobra muda de lugar com o polegar: oclusão e sulco acompanham
    skin.onBeforeCompile = (shader, renderer) => {
      compile.call(skin, shader, renderer); shader.uniforms.flexed = this.flex;
      shader.vertexShader = 'attribute vec4 flex;uniform vec2 flexed;\n' + shader.vertexShader.replace('vAO=skinAO;vGroove=groove;', 'vAO=clamp(skinAO+dot(flex.xz,flexed),0.,1.);vGroove=clamp(groove+dot(flex.yw,flexed),0.,1.);');
    };
    this.skin = new THREE.SkinnedMesh(built.geometry, skin);
    this.skin.add(base); this.skin.updateMatrixWorld(true); this.skin.bind(new THREE.Skeleton([base, this.thumbTip, this.index, this.thumb]));
    this.skin.receiveShadow = true; this.skin.frustumCulled = false; this.root.add(this.skin);
    // Quem faz a sombra é uma cópia com poucos triângulos, que não aparece na imagem: a sombra é refeita a cada quadro.
    const caster = this.caster = new THREE.SkinnedMesh(built.rough, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); caster.bind(this.skin.skeleton, this.skin.bindMatrix); caster.castShadow = true; caster.frustumCulled = false; this.root.add(caster);
    const nails = built.nails.map(n => {
      const mesh = new THREE.SkinnedMesh(n.geometry, nail);
      mesh.bind(this.skin.skeleton, this.skin.bindMatrix); mesh.receiveShadow = true; mesh.frustumCulled = false; this.root.add(mesh); return mesh;
    });
    this.thumbNail = nails.pop()!; this.nails.push(...nails);
    this.pose(0, 0);
  }
  /**
   * charge: o polegar arma, com a base recuando, a junta do meio subindo e a ponta dobrando para dentro do punho.
   * release: o polegar estala para a frente, esticado, por onde estava a burquinha, e a ponta do indicador abre.
   */
  pose(charge: number, release: number) {
    const armed = charge * (1 - release), amount = [armed, release]; // se vierem juntos, o estalo desfaz a carga
    const set = (bone: THREE.Bone, rest: THREE.Vector3, key: keyof Rig) => {
      bone.position.copy(rest); bone.quaternion.identity();
      RIGS.forEach((rig, i) => { bone.position.addScaledVector(STEP.copy(rig[key].at).sub(rest), amount[i]); bone.quaternion.multiply(TURN.identity().slerp(rig[key].turn, amount[i])); });
    };
    set(this.thumb, JOINTS[0], 'first'); set(this.thumbTip, LINK, 'tip'); set(this.index, HOOK, 'index');
    this.flex.value.set(armed, release);
    for (const mesh of [this.skin, this.caster, this.thumbNail]) if (mesh) { mesh.morphTargetInfluences![0] = armed; mesh.morphTargetInfluences![1] = release; }
  }
}
const STEP = new THREE.Vector3(), TURN = new THREE.Quaternion();
