import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch, SUN } from './light.ts';
import { blob, bone, polygonize, type Shape } from './sdf.ts';
import { CURB, height } from './field.ts';
import { on } from './fx-keys.ts';

/**
 * Coisas da rua: o que a turma largou na calçada. Só desenho, sempre do lado de fora do meio-fio, onde nenhuma bolinha chega.
 * Medidas em cm reais. Tudo de um lado da rua vira uma malha só, com a cor em cada vértice: uma chamada de desenho por lado.
 */
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), WALK = CURB.height - .35;
type Piece = THREE.BufferGeometry;
type Paint = number | ((p: THREE.Vector3, c: THREE.Color) => void);
/** Prepara uma peça para a junção: sem índice, sem uv e com a cor em cada vértice. */
function dye(g: Piece, paint: Paint): Piece {
  const out = g.index ? g.toNonIndexed() : g; out.deleteAttribute('uv'); if (!out.getAttribute('normal')) out.computeVertexNormals();
  const at = out.getAttribute('position'), color = new Float32Array(at.count * 3), p = new THREE.Vector3(), c = new THREE.Color(typeof paint === 'number' ? paint : 0xffffff);
  for (let i = 0; i < at.count; i++) { if (typeof paint !== 'number') paint(p.fromBufferAttribute(at, i), c); c.toArray(color, i * 3); }
  out.setAttribute('color', new THREE.BufferAttribute(color, 3)); return out;
}
const join = (list: Piece[]) => mergeGeometries(list)!;
const box = (w: number, h: number, d: number, x: number, y: number, z: number, paint: Paint, turn = 0) => dye(new THREE.BoxGeometry(w, h, d).rotateY(turn).translate(x, y, z), paint);
const rod = (points: THREE.Vector3[], r: number, paint: Paint, seg = 8, round = 6) => dye(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), seg, r, round), paint);

/** Vira-lata caramelo dormindo, focinho no chão para o lado -x. */
function dog(lite = false) {
  const shapes: Shape[] = [
    bone(V(-13, 9.6, 0), V(15, 9, 0), 9.6, 9, 6), blob(V(19, 9, 2), [10, 9, 9], 5), blob(V(-15, 9.5, 1), [9, 9.8, 9], 5),
    bone(V(-20, 11, 3), V(-29, 8.4, 7), 6.6, 5.2, 4), blob(V(-32, 7.6, 9), [6.3, 5.5, 5.6], 3), bone(V(-36, 5.2, 11), V(-43, 3.6, 13.5), 3.5, 2.3, 2.5), blob(V(-44.8, 4.6, 14.1), [1.5, 1.2, 1.5], .8),
    bone(V(-29.5, 12, 13), V(-28, 6, 16), 2, 1.5, 1.4), bone(V(-30.5, 12, 5), V(-28.5, 16.5, 3), 2.2, .8, 1.4), // uma orelha caída, a outra em pé
    bone(V(-17, 4.4, 9), V(-33, 2.1, 20), 3.2, 1.9, 2.5), blob(V(-35.5, 2, 21.5), [3.2, 2, 2.4], 1.5), bone(V(-16, 3.6, 7), V(-25, 2, 19), 3, 2, 2.5), blob(V(-26.5, 2, 21), [2.7, 1.9, 2.5], 1.5),
    blob(V(18, 7.4, 8), [8, 7.2, 4.4], 3), bone(V(13, 3, 12), V(2, 2.1, 15), 2.6, 1.8, 2), blob(V(-.5, 2, 15.5), [3.2, 1.9, 2.2], 1.4),
    bone(V(27, 6, 1), V(33, 2.4, 9), 2.4, 1.9, 2.5), bone(V(33, 2.4, 9), V(26, 1.9, 18), 1.9, 1.2, 1.5),
  ];
  const fur = new THREE.Color(0xb06f33), back = new THREE.Color(0x84491c), pale = new THREE.Color(0xd9b184), dark = new THREE.Color(0x1e130d), S = THREE.MathUtils.smoothstep;
  return dye(polygonize([{ name: 'dog', join: .5, shapes }], lite ? 1.8 : 1.25).geometry, (p, c) => {
    c.copy(fur).lerp(back, S(p.y, 11, 18) * .75).lerp(pale, (1 - S(p.y, 2, 6.5)) * .75).lerp(pale, S(-p.x, 36, 41) * .5).lerp(dark, S(-p.x, 43.2, 44)).lerp(back, p.x < -26 && p.x > -32 && (p.z > 14.2 || p.y > 13.6) ? .8 : 0);
    const eye = Math.hypot((p.x + 35.2) / 1.5, (p.y - 8.6) / .55, (p.z - 13.4) / 2); c.lerp(dark, 1 - S(eye, .8, 1.3)); // olho fechado
  });
}
/** Carrinho de rolimã: tábua, dois eixos e quatro rolamentos. A frente é -z. */
function cart() {
  const wood = 0x8d6038, pale = 0xa9794a, list = [box(13, 2.2, 88, -7, 11, 0, wood), box(13, 2.2, 88, 7, 11, 2, pale), box(56, 4.5, 6, 0, 7.6, 32, 0x6d4526), box(52, 4.5, 6, 0, 7.6, -35, 0x7a5030, .16), box(26, 3, 5, 0, 13.4, 36, wood), box(26.2, .5, 9, 0, 12.1, -30, 0xa83222)];
  for (const [x, z] of [[-29, 32], [29, 32], [-27, -39.5], [27, -30.5]]) {
    list.push(dye(new THREE.TorusGeometry(4.3, 1.1, 7, 18).rotateY(Math.PI / 2).translate(x, 5.4, z), 0x9a9a98), dye(new THREE.CylinderGeometry(3.4, 3.4, 1.4, 14).rotateZ(Math.PI / 2).translate(x, 5.4, z), 0x3a3634), dye(new THREE.CylinderGeometry(1.5, 1.5, 3.4, 10).rotateZ(Math.PI / 2).translate(x, 5.4, z), 0xb9b6ae));
  }
  list.push(rod([V(-23, 10, -38), V(-15, 9, -56), V(4, .8, -66), V(20, .8, -56), V(22, 10, -32)], .7, 0xd8c9a2, 22, 5));
  return join(list);
}
/** Chinelo de dedo: a ponta é -z. */
function sandal(side: 1 | -1, sole: number, strap: number) {
  const s = new THREE.Shape(), w = (t: number) => 3.5 + 1.35 * Math.sin(Math.PI * Math.min(1, t * 1.06)) ** .7 * (t < .5 ? .55 : 1), n = 22, L = 25;
  for (let i = 0; i <= n; i++) { const t = i / n, x = w(t) * Math.sqrt(1 - Math.abs(2 * t - 1) ** 5), y = (t - .5) * L; i ? s.lineTo(x, y) : s.moveTo(x, y); }
  for (let i = n; i >= 0; i--) { const t = i / n; s.lineTo(-w(t) * Math.sqrt(1 - Math.abs(2 * t - 1) ** 5) * .94 + side * .3, (t - .5) * L); }
  const slab = new THREE.ExtrudeGeometry(s, { depth: 1.7, bevelEnabled: false, curveSegments: 1 }).rotateX(-Math.PI / 2), edge = new THREE.Color(sole), pale = edge.clone().lerp(new THREE.Color(0xe6dcc4), .28);
  return join([dye(slab, (p, c) => { c.copy(p.y > 1.6 ? pale : edge); }), ...[-1, 1].map(k => rod([V(side * .4, 1.7, -7.5), V(k * 2 + side * .2, 4.6, -3.5), V(k * 3.9, 4.2, 2), V(k * 4, 1.5, 6.5)], .62, strap, 9, 5))]);
}
/** Bola de capotão, gasta: cada ponta do icosaedro cortada a um terço da aresta é um gomo preto de cinco lados. */
function ball() {
  const ico = new THREE.IcosahedronGeometry(1, 0).getAttribute('position'), sides = Array.from({ length: ico.count / 3 }, (_, f) => new THREE.Matrix3().set(...([0, 1, 2].flatMap(r => [0, 1, 2].map(k => ico.getComponent(f * 3 + k, r))) as Parameters<THREE.Matrix3['set']>)).invert()), g = new THREE.IcosahedronGeometry(11, 8), at = g.getAttribute('position'), m = new THREE.Vector3(), q = new THREE.Vector3(); let i = 0, black = false;
  return dye(g, (_, c) => { if (i % 3 === 0) { m.set(0, 0, 0); for (let k = 0; k < 3; k++) m.add(q.fromBufferAttribute(at, i + k)); black = sides.some(s => { const { x, y, z } = q.copy(m).applyMatrix3(s), all = x + y + z; return Math.min(x, y, z) >= 0 && Math.max(x, y, z) > all * 2 / 3; }); } i++; c.set(black ? 0x2a2420 : 0xbcab8c); }).rotateX(.5).rotateZ(.4).translate(0, 11, 0);
}
const MANGO = [0xc97a1e, 0xb9471f, 0xc4941f, 0x8f8f2a];
const mango = (x: number, y: number, z: number, i: number, r = 4.2) => dye(new THREE.SphereGeometry(r, 12, 9).scale(1.28, 1, .95).rotateY(i * 1.9).translate(x, y, z), MANGO[i % 4]);
/** Caixote de feira com mangas. */
function crate() {
  const a = 0xb58a58, b = 0x94693d, list: Piece[] = [];
  for (const s of [-1, 1]) { for (let k = 0; k < 3; k++) { const y = 3.5 + k * 8; list.push(box(50, 6.2, 1, 0, y, s * 15, k % 2 ? b : a), box(1, 6.2, 29, s * 24.5, y, 0, k % 2 ? a : b)); } for (const t of [-1, 1]) list.push(box(3.4, 23.5, 3.4, s * 22.4, 12, t * 12.8, b)); }
  list.push(box(48, 1, 29, 0, 1, 0, b)); let i = 0; for (const [x, z, y] of [[-17, -7, 20], [-6, -8, 21], [6, -7, 20], [17, -8, 20], [-16, 6, 20.5], [-5, 6, 21], [7, 7, 20], [17, 5, 21], [-9, -1, 26], [4, 0, 26.5], [13, -1, 25]]) list.push(mango(x, y, z, i++, 5)); return join(list);
}
function stool() { const a = 0x8d6038, b = 0x6d4526; return join([box(44, 3, 22, 0, 29, 0, a), box(3, 28, 19, -16, 14, 0, b), box(3, 28, 19, 16, 14, 0, b), box(32, 4, 2.4, 0, 20, 0, b)]); }
/** Tampinha de garrafa: a de costas mostra o lado de dentro. */
function cap(color: number, over: boolean) { const g = new THREE.LatheGeometry([[0, .62], [1.12, .6], [1.3, .42], [1.5, 0]].map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 12), lid = dye(g, color); return over ? lid.rotateX(Math.PI).translate(0, .62, 0) : lid; }
/** Pipa com rabiola: o bico de baixo fica em y = 0 e a rabiola desce dali. */
function kite() {
  const w = 29, top = 74, mid = 50, faces: Piece[] = [], tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, color: number) => faces.push(dye(new THREE.BufferGeometry().setFromPoints([a, b, c, a, c, b]), color));
  const up = V(0, top, 0), low = V(0, 0, 0), l = V(-w, mid, -3), r = V(w, mid, -3), c = V(0, mid, 1.5), red = 0xc8321f, gold = 0xe9b52c;
  tri(up, l, c, red); tri(up, c, r, gold); tri(low, c, l, gold); tri(low, r, c, red); faces.push(rod([low, c, up], .35, 0xcaa56c, 6, 4), rod([l, c, r], .35, 0xcaa56c, 6, 4));
  const tail = new THREE.CatmullRomCurve3([low, V(4, -14, 2), V(-3, -30, 4), V(6, -46, 2), V(2, -60, 5)]); faces.push(dye(new THREE.TubeGeometry(tail, 20, .22, 3), 0xe8dcc0));
  for (let i = 1; i <= 9; i++) { const p = tail.getPoint(i / 9), s = 3.4 - i * .12, k = i % 2 ? 1 : -1; tri(p, p.clone().add(V(-s, 1.6 * k, .6)), p.clone().add(V(-s, -1.5, -.4)), i % 3 ? 0xf0e6cf : red); tri(p, p.clone().add(V(s, -1.6 * k, .6)), p.clone().add(V(s, 1.5, -.4)), i % 3 ? 0xf0e6cf : gold); }
  return join(faces);
}

type Thing = { make: (lite?: boolean) => Piece; x: number; z: number; turn?: number; y?: number; roll?: number; /** meia-largura e meia-profundidade da sombra de contato, e a altura que projeta sombra */ foot?: [number, number]; tall?: number };
const pair = (x: number, z: number, turn: number, sole: number, strap: number): Thing[] => [{ make: () => sandal(1, sole, strap), x: x - 6, z, turn, foot: [6, 14] }, { make: () => sandal(-1, sole, strap), x: x + 7, z: z + 4, turn: turn - .35, foot: [6, 14] }];
const caps = (x: number, z: number, n: number, seed: number): Thing[] => Array.from({ length: n }, (_, i) => { const a = i * 2.4 + seed, d = 3 + 3.6 * Math.sqrt(i); return { make: () => cap([0xb9382a, 0xd0a33a, 0x3f7f4a, 0xb8b2a6, 0x2f6b8f][(i + seed) % 5], i % 4 === 3), x: x + Math.cos(a) * d * 1.9, z: z - Math.abs(Math.sin(a)) * d, foot: [1.9, 1.9] as [number, number] }; });
/** O lado da mangueira, atrás do círculo. */
const FRONT: Thing[] = [
  { make: dog, x: 86, z: -610, turn: -.22, foot: [37, 18], tall: 15 },
  { make: cart, x: -84, z: -575, turn: .95, foot: [26, 46], tall: 12 },
  { make: ball, x: -6, z: -470, foot: [10, 10], tall: 20 },
  ...pair(-52, -372, .5, 0x1f7f86, 0xe2b53a), ...pair(46, -520, -.5, 0xb03a2c, 0xefe2c6),
  { make: crate, x: 18, z: -850, turn: .25, foot: [28, 18], tall: 26 }, { make: () => mango(0, 3.6, 0, 1), x: -40, z: -835, foot: [6, 5] }, { make: () => mango(0, 3.6, 0, 2), x: -66, z: -870, foot: [6, 5] },
  ...caps(34, -336, 9, 1), ...caps(-88, -338, 5, 3),
  { make: kite, x: -92, z: -850, y: 78, turn: .25, roll: .5 },
];
/** O outro lado, que se vê ao jogar de volta do fundo. */
const BACK: Thing[] = [
  { make: crate, x: 62, z: 262, turn: -.3, foot: [28, 18], tall: 26 }, { make: stool, x: -42, z: 226, turn: .35, foot: [24, 13], tall: 30 }, { make: ball, x: 12, z: 190, foot: [10, 10], tall: 20 },
  ...pair(-20, 132, 2.6, 0x3c6e3f, 0xe8d9b0), ...caps(40, 72, 8, 2),
];
/** Manchas de sombra para `contacts()`, em ground.ts: x, z, ao longo, de través, giro, força e se é sombra de sol. */
export const SHADES = on('rua') ? [...FRONT, ...BACK].flatMap(({ x, z, turn = 0, foot, tall = 0 }) => {
  if (!foot) return []; const flat = Math.hypot(SUN.x, SUN.z), list: [number, number, number, number, number, number, number][] = [[x, z, foot[0] * 1.3, foot[1] * 1.3, turn, .62, 0]];
  if (tall) { const reach = tall * .8 * flat / SUN.y, wide = Math.min(foot[0], foot[1]); list.push([x - SUN.x / flat * reach, z - SUN.z / flat * reach, wide + reach, (foot[0] + foot[1]) * .55, Math.atan2(SUN.z, -SUN.x), .7, 1]); } return list;
}) : [];

/** A linha da pipa, que some na copa. */
const LINE_UP = (k: Thing) => rod([V(k.x - 22, k.y! + 62, k.z), V(k.x - 10, k.y! + 96, k.z - 6), V(k.x + 16, k.y! + 150, k.z - 12)], .3, 0xe8dcc0, 8, 3);

function side(things: Thing[], material: THREE.Material, lite: boolean) {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), list = things.map(t => t.make(lite).applyMatrix4(m.compose(V(t.x, t.y ?? height(t.x, t.z), t.z), q.setFromEuler(new THREE.Euler(0, t.turn ?? 0, t.roll ?? 0, 'YXZ')), V(1, 1, 1))));
  for (const t of things) if (t.make === kite) list.push(LINE_UP(t));
  return new THREE.Mesh(join(list), material);
}
/** `lite` nos celulares: menos detalhe no que é mais demorado de esculpir. */
export function createProps(lite = false) {
  const material = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .72 }), {
    key: 'props', color: `{float n=texture2D(tNoise,vRest.xy*.021+vRest.z*.013).r,m=texture2D(tNoise,vRest.xz*.11+vRest.y*.07).b;diffuseColor.rgb*=(.72+.56*n)*(.84+.32*m);diffuseColor.rgb*=mix(.50,1.,smoothstep(0.,7.,vPos.y-${WALK.toFixed(2)}));}`,
    output: 'outgoingLight+=diffuseColor.rgb*vec3(1.,.82,.64)*.16;',
  });
  const group = new THREE.Group(); group.add(side(FRONT, material, lite), side(BACK, material, lite)); return group;
}
/** Para os testes: onde cada coisa está. */
export const PLACES = [...FRONT, ...BACK].map(({ x, z, foot }) => ({ x, z, reach: Math.max(...(foot ?? [0, 0])) }));
