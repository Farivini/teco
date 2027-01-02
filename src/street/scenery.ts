import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch, shared } from './light.ts';
import { on } from './fx-keys.ts';
import { EYE, groundAt, PITCH, rayAt, FOCAL } from './view.ts';
import { blob, bone, polygonize } from './sdf.ts';
import { ARENA, CURB, curbPath, height, STONES, TOWN, STONE_SCALE, stoneShape } from './field.ts';

/**
 * Rua brasileira no fim da tarde, montada como diorama a partir da vista de referência.
 * `spot` recebe a coluna em pixels e a distância em cm; `rise` converte uma linha da imagem em altura.
 */
const depthOf = (d: number, y = 0) => (EYE - y) * Math.sin(PITCH) + d * Math.cos(PITCH);
const spot = (px: number, d: number) => new THREE.Vector3((px - 836) / FOCAL * depthOf(d), 0, -d);
const rise = (row: number, d: number) => { const r = rayAt(836, row); return EYE + r.y * (d / -r.z); };
function random(seed: number) { let x = seed | 0 || 1; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; }; }

const BRICK = /* glsl */`
  // x: tijolo (1) ou junta (0); y: variação por tijolo
  vec2 brick(vec2 p,vec2 s){vec2 q=p/s;float row=floor(q.y);q.x+=.5*mod(row,2.)+.08*sin(row*7.);vec2 i=floor(q),f=fract(q);vec2 e=min(f,1.-f)*s;float n=texture2D(tNoise,p*.045).b-.5;
    return vec2(smoothstep(.06,.30,min(e.x,e.y)+n*.25),fract(sin(dot(i,vec2(12.98,78.23)))*4375.85));}
`;
/** Um material por aparência: trocar de material custa mais ao celular do que desenhar a casa. */
const made = new Map<string, THREE.MeshStandardMaterial>();
function once<M extends THREE.MeshStandardMaterial>(key: string, make: () => M) { let m = made.get(key) as M | undefined; if (!m) made.set(key, m = make()); return m; }
/** A cor entra como valor, e não no texto: todas as casas usam o mesmo programa da placa de vídeo. */
const wallMaterial = (kind: 'plaster' | 'brick' | 'paint', color = 0xffffff) => once(`${kind}${color}`, () => newWall(kind, color));
function newWall(kind: 'plaster' | 'brick' | 'paint', color: number) {
  const c = new THREE.Color(color), wash = new THREE.Vector3(c.r, c.g, c.b);
  const paint = kind === 'paint';
  return patch(new THREE.MeshStandardMaterial({ roughness: .95 }), {
    key: `wall-${kind}`, uniforms: { wash: { value: wash } }, head: BRICK + 'float gH;uniform vec3 wash;',
    color: /* glsl */`{vec2 p=vRest.xy;float n=texture2D(tNoise,p/58.).r,m=texture2D(tNoise,p/21.).b,s=texture2D(tNoise,p/150.+.3).r,spots=texture2D(tNoise,p/33.).a;
      vec2 b=brick(p,vec2(6.6,2.5));
      vec3 clay=mix(vec3(.36,.115,.055),vec3(.56,.23,.115),b.y)*(.7+.6*m);vec3 raw=mix(vec3(.34,.23,.16),clay,b.x);
      vec3 plaster=${kind === 'plaster' ? 'mix(vec3(.50,.335,.235),vec3(.70,.50,.355),smoothstep(.3,.7,n))' : paint ? 'wash*mix(.72,1.12,smoothstep(.25,.75,n))' : 'vec3(.5,.3,.2)'};
      plaster*=.80+.36*m;plaster=mix(plaster,plaster*vec3(.62,.60,.60),smoothstep(.52,.72,s)*.7);
      float worn=${kind === 'brick' ? '1.' : paint ? 'smoothstep(.66,.70,n+.10*m)*.6' : 'smoothstep(.600,.632,s*.60+n*.38+.07*m)'};
      // escorridos de chuva e umidade no rodapé
      float streak=texture2D(tNoise,vec2(p.x/19.,p.y/260.)).b;plaster*=1.-.30*smoothstep(.52,.75,streak)*smoothstep(0.,45.,p.y);
      vec3 c=mix(plaster,raw,worn);c*=mix(.48,1.,smoothstep(-1.,13.+8.*n,p.y));gH=mix(m*.30+n*.5+.35,b.x*.40+m*.2,worn);diffuseColor.rgb=c;}`,
    normal: 'normal=bumpBy(normal,-vViewPosition,gH*1.87);', output: `outgoingLight+=diffuseColor.rgb*vec3(1.,.80,.60)*${paint ? '.62' : '.20'};`,
  });
}
const plain = (color: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => once(`plain${color}${JSON.stringify(extra)}`, () => patch(new THREE.MeshStandardMaterial({ color, roughness: .8, ...extra }), { key: 'plain' }));

function panel(a: THREE.Vector3, b: THREE.Vector3, h0: number, h1: number, material: THREE.Material, thick = 5) {
  const l = Math.hypot(b.x - a.x, b.z - a.z), g = new THREE.BoxGeometry(l, 1, thick, 24, 1, 1), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) + l / 2, t = x / l; p.setXYZ(i, x, p.getY(i) > 0 ? h0 + (h1 - h0) * t + .5 * Math.sin(x * .31) * Math.sin(x * .13 + 1) : -2, p.getZ(i) - thick / 2); }
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, material); mesh.position.copy(a); mesh.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x); return mesh;
}
function tube(points: THREE.Vector3[], r: number, seg = 10, round = 6, closed = false) { return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, closed, 'catmullrom', .1), seg, r, round, closed); }
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function leafShape(length: number, width: number, bend: number, rows = 5) {
  const pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= rows; i++) {
    const t = i / rows, w = width * Math.pow(Math.sin(Math.PI * Math.min(1, .04 + t * .96)), .8) * (1 - .25 * t), y = -bend * t * t * length, x = length * t * (1 - .12 * bend * t);
    pos.push(x, y + w * .22, -w, x, y, 0, x, y + w * .22, w);
    if (i < rows) { const a = i * 3; idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3, a + 1, a + 2, a + 4, a + 2, a + 5, a + 4); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/**
 * Junta tudo que não se mexe e tem o mesmo material numa malha só, já no lugar: a cena fica igual com menos ordens de desenho.
 * `rest` guarda a posição de antes, que é por onde tijolo, telha e casca sabem onde estão.
 */
function join(root: THREE.Object3D) {
  root.updateMatrixWorld(true); const inverse = root.matrixWorld.clone().invert(), same = new Map<THREE.Material, THREE.Mesh[]>();
  root.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && !(m as THREE.InstancedMesh).isInstancedMesh && (m.material as THREE.MeshStandardMaterial).isMeshStandardMaterial) same.set(m.material as THREE.Material, [...same.get(m.material as THREE.Material) ?? [], m]); });
  for (const [material, list] of same) {
    const parts = list.map(m => { const from = m.geometry.index ? m.geometry : mergeVertices(m.geometry), g = new THREE.BufferGeometry(); for (const n of ['position', 'normal']) g.setAttribute(n, from.getAttribute(n).clone()); g.setIndex(from.index!.clone()); g.setAttribute('rest', from.getAttribute('position').clone()); return g.applyMatrix4(inverse.clone().multiply(m.matrixWorld)); });
    list.forEach(m => m.removeFromParent()); material.defines = { ...material.defines, JOINED: '' }; root.add(new THREE.Mesh(mergeGeometries(parts)!, material));
  }
}
/** Folhas com luz atravessada: o verso aceso é mais amarelo que a face iluminada. */
let leafy: THREE.ShaderMaterial | undefined;
function leafMaterial() {
  return leafy ??= new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { ...shared }, vertexColors: false,
    vertexShader: `varying vec3 vN;varying vec3 vP;varying vec3 vC;varying vec3 vR;void main(){vR=position;vC=instanceColor;mat4 m=modelMatrix*instanceMatrix;vN=normalize(mat3(m)*normal);vec4 w=m*vec4(position,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: /* glsl */`varying vec3 vN;varying vec3 vP;varying vec3 vC;varying vec3 vR;uniform sampler2D tNoise;uniform vec3 sunDir;
      void main(){vec3 V=normalize(cameraPosition-vP),N=normalize(vN);if(dot(N,V)<0.)N=-N;float l=dot(N,sunDir);
        // vC.r: matiz, vC.g: exposição ao sol, vC.b: oclusão dentro da copa
        float open=vC.g*smoothstep(.34,.68,texture2D(tNoise,vP.xy*${(.0085 / TOWN).toFixed(5)}+vP.z*${(.006 / TOWN).toFixed(5)}).r)*1.25+.08;
        vec3 deep=mix(vec3(.026,.066,.012),vec3(.058,.092,.014),vC.r),glow=mix(vec3(.13,.215,.010),vec3(.50,.36,.022),vC.r);
        vec3 c=deep*(vec3(.50,.55,.62)*(.65+.35*N.y)+vec3(.35,.24,.13));
        c+=deep*vec3(3.6,2.7,1.6)*max(0.,l)*open*1.25;c+=glow*vec3(1.5,1.15,.72)*max(0.,-l+.20)*open*1.45;
        vec3 H=normalize(V+sunDir);c+=vec3(1.,.86,.62)*pow(max(0.,dot(N,H)),30.)*.32*open;
        float vein=smoothstep(.09,.0,abs(vR.z));c=mix(c,c*1.55+.01,vein*.5);c*=mix(.16,.92,vC.b*vC.b);
        ${on('cor') ? 'c*=vec3(.86,1.14,.92);' : ''}float d=length(cameraPosition-vP);c=mix(c,vec3(1.02,.76,.46),1.-exp(-max(0.,d-${200 * TOWN}.)/${3400 * TOWN}.));
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
type Leaf = { p: THREE.Vector3; dir: THREE.Vector3; roll: number; s: number; hue: number; sun: number; ao: number };
/** A folhagem em quadras de `block`: a câmera pula as que ficaram fora do quadro, sem mudar folha nenhuma. */
function leaves(list: Leaf[], g: THREE.BufferGeometry, material: THREE.Material, block = 300) {
  const blocks = new Map<string, Leaf[]>(), group = new THREE.Group(); for (const l of list) { const key = [l.p.x, l.p.y, l.p.z].map(v => Math.floor(v / block)).join(); if (!blocks.has(key)) blocks.set(key, []); blocks.get(key)!.push(l); }
  for (const some of blocks.values()) group.add(cluster(some, g, material)); return group;
}
function cluster(list: Leaf[], g: THREE.BufferGeometry, material: THREE.Material) {
  const mesh = new THREE.InstancedMesh(g, material, list.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), r = new THREE.Quaternion(), X = V(1, 0, 0), c = new THREE.Color();
  list.forEach((l, i) => { q.setFromUnitVectors(X, l.dir); r.setFromAxisAngle(X, l.roll); mesh.setMatrixAt(i, m.compose(l.p, q.multiply(r), V(l.s, l.s, l.s))); mesh.setColorAt(i, c.setRGB(l.hue, l.sun, l.ao)); });
  mesh.computeBoundingSphere(); return mesh; // fora do campo de visão, a copa não custa nada
}

function sky() {
  const glow = rayAt(455, -40).normalize();
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { ...shared, glow: { value: glow } }, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: /* glsl */`varying vec3 d;uniform vec3 glow;uniform sampler2D tNoise;
    void main(){vec3 n=normalize(d);float y=max(0.,n.y);vec3 c=mix(vec3(1.08,.80,.55),vec3(.44,.62,.90),smoothstep(-.02,.34,y));
      vec2 p=n.xz/(n.y+.16);float a=texture2D(tNoise,p*.085+.1).r*.62+texture2D(tNoise,p*vec2(.23,.31)).r*.28+texture2D(tNoise,p*.9).b*.10;
      float cloud=smoothstep(.45,.66,a)*smoothstep(.0,.06,y);c=mix(c,mix(vec3(.96,.74,.57),vec3(1.12,1.0,.88),smoothstep(.5,.72,a)),cloud*.85);
      float k=max(0.,dot(n,glow));c+=vec3(1.5,.92,.42)*pow(k,12.)*.34+vec3(2.6,2.0,1.2)*pow(k,90.)*.7;
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(40000, 32, 20), m); mesh.position.y = EYE; mesh.renderOrder = 2; mesh.frustumCulled = false; return mesh;
}
function hills() {
  const group = new THREE.Group();
  for (const [d, row, amp, color, seed] of [[4200, 146, 26, 0x9a9468, 3], [3000, 163, 20, 0x6f7440, 8]] as const) {
    const n = 90, w = 5200, pos: number[] = [], idx: number[] = [], h = rise(row, d), k = d / FOCAL;
    for (let i = 0; i <= n; i++) { const x = (i / n - .5) * w; const y = h + amp * k * (.8 * Math.sin(i * .21 + seed) + .4 * Math.sin(i * .53 + seed * 2) + .18 * Math.sin(i * 1.7) + .10 * Math.sin(i * 3.9)) * .55; pos.push(x, y, -d, x, -40, -d); if (i < n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    group.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, fog: true })));
  }
  return group;
}

type Opening = [x: number, y: number, w: number, h: number, door?: boolean];
function house(pxA: number, pxB: number, d: number, topRow: number, roofRow: number, color: number, openings: Opening[], deep = 150, yaw = 0) {
  const a = spot(pxA, d); return building(a, spot(pxB, d).x - a.x, rise(topRow, d), rise(roofRow, d), color, openings, deep, yaw);
}
function building(a: THREE.Vector3, w: number, h: number, roof: number, color: number, openings: Opening[], deep: number, yaw = 0) {
  const group = new THREE.Group();
  const g = new THREE.BoxGeometry(w, h + 4, deep); g.translate(w / 2, h / 2 - 2, -deep / 2); group.add(new THREE.Mesh(g, wallMaterial('paint', color)));
  const frame: THREE.BufferGeometry[] = [], glass: THREE.BufferGeometry[] = [];
  for (const [x, y, ow, oh] of openings) {
    const o = new THREE.PlaneGeometry(ow * w, oh * h); o.translate((x + ow / 2) * w, (y + oh / 2) * h, .5); glass.push(o);
    for (const [bx, by, bw, bh] of [[x - .015, y - .015, ow + .03, .03], [x - .015, y + oh - .015, ow + .03, .03], [x - .015, y, .03, oh], [x + ow - .015, y, .03, oh], [x + ow / 2 - .01, y, .02, oh]]) { const f = new THREE.BoxGeometry(bw * w, bh * h, 1.6); f.translate((bx + bw / 2) * w, (by + bh / 2) * h, .8); frame.push(f); }
  }
  if (glass.length) { group.add(new THREE.Mesh(mergeGeometries(glass)!, plain(0x3a2a20, { roughness: .4 }))); group.add(new THREE.Mesh(mergeGeometries(frame)!, plain(0xb08a68))); }
  // telhado de barro em duas águas, com cumeeira paralela à fachada
  const over = 7, tile = once('roof', () => patch(new THREE.MeshStandardMaterial({ roughness: .9, side: THREE.DoubleSide }), { key: 'roof', head: 'float gT;', color: `{vec2 p=vRest.xy;float wave=.5+.5*cos(p.x*1.55),row=fract(p.y/6.5);float n=texture2D(tNoise,p/27.).r,id=fract(sin(floor(p.x/4.05)*12.9+floor(p.y/6.5)*78.2)*437.5);gT=wave*.9+row*.5;diffuseColor.rgb=mix(vec3(.30,.095,.045),vec3(.60,.235,.115),id*.6+n*.5)*mix(.35,1.1,wave)*mix(.65,1.05,row);}`, normal: 'normal=bumpBy(normal,-vViewPosition,gT);' }));
  for (const s of [1, -1]) {
    const run = deep / 2 + over, up = roof - h, len = Math.hypot(run, up), r = new THREE.PlaneGeometry(w + over * 2, len); r.translate(w / 2, len / 2, 0);
    const m = new THREE.Mesh(r, tile); m.position.set(0, h - up * over / run + 1, -deep / 2 + s * run); m.rotation.x = s * -(Math.PI / 2 - Math.atan2(up, run)); group.add(m);
  }
  const eave = new THREE.BoxGeometry(w + over * 2, 1.8, 1.8); eave.translate(w / 2, h - .8, over - 1); group.add(new THREE.Mesh(eave, plain(0x5b3322)));
  group.position.copy(a); group.rotation.y = yaw; return group;
}

function tree(rand: () => number, leafList: Leaf[]) {
  const D = 285, P = (x: number, row: number, dz = 0, d = D) => { const p = spot(x, d - dz); p.y = rise(row, d - dz); return p; };
  const k = depthOf(D) / FOCAL, r = (px: number) => px * k * .86, shapes = [
    bone(P(952, 226), P(946, 150), r(54), r(43), 9), bone(P(946, 150), P(936, 108), r(43), r(38), 9),
    bone(P(934, 112), P(888, 58), r(33), r(25), 8), bone(P(888, 58), P(822, -12), r(25), r(19), 6), bone(P(822, -12), P(770, -70, 14), r(19), r(12), 5),
    bone(P(966, 124), P(1012, 70), r(36), r(29), 8), bone(P(1012, 70), P(1086, -8), r(29), r(23), 6), bone(P(1086, -8), P(1160, -80, 10), r(23), r(14), 5),
    bone(P(905, 78, -8), P(910, -30, -22), r(17), r(11), 5), bone(P(1000, 84, -6), P(985, -40, -30), r(17), r(12), 5),
    bone(P(935, 205), P(872, 236, 12), r(25), r(9), 9), bone(P(968, 208), P(1036, 238, 10), r(26), r(9), 9), bone(P(950, 210, 12), P(938, 242, 34), r(27), r(9), 9), bone(P(958, 210, 14), P(992, 244, 32), r(22), r(8), 9), bone(P(925, 212, 8), P(893, 243, 27), r(20), r(7), 9),
    blob(P(930, 170, 14), [r(20), r(24), r(16)], 7), blob(P(972, 140, 14), [r(16), r(18), r(12)], 7),
  ];
  const { geometry } = polygonize([{ name: 'trunk', join: .01, shapes }], 1.9);
  const bark = patch(new THREE.MeshStandardMaterial({ roughness: .95 }), {
    key: 'bark', head: 'float gB;', color: `{float a=atan(vRest.x-${P(948, 150).x.toFixed(1)},vRest.z+${D - 6}.);vec2 p=vec2(vRest.x+vRest.z*.6+3.*texture2D(tNoise,vRest.xy/60.).r,vRest.y*.15);
      float n=texture2D(tNoise,p/34.,1.2).g,m=texture2D(tNoise,p/26.,1.2).b,l=texture2D(tNoise,vRest.xy/70.).r;gB=smoothstep(.0,.32,n)*.8+m*.7;
      diffuseColor.rgb=mix(vec3(.034,.018,.010),vec3(.135,.075,.041),gB*.72)*(.7+.7*l);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.17,.17,.075),smoothstep(.55,.72,l)*.35);}`,
    // De longe, a casca tem menos relevo: detalhe menor que um pixel serrilha
    normal: '{vec2 w=fwidth(vRest.xz);normal=bumpBy(normal,-vViewPosition,gB*1.43*min(1.,.12/max(w.x+w.y,1e-4)));}',
    output: '{vec3 V=normalize(vViewPosition);vec3 L=normalize((viewMatrix*vec4(sunDir,0.)).xyz);outgoingLight+=diffuseColor.rgb*vec3(2.6,1.7,1.0)*pow(1.-saturate(dot(normal,V)),2.)*saturate(dot(normal,L)+.35);}',
  });
  const group = new THREE.Group(); group.add(new THREE.Mesh(geometry, bark));
  // Copa: rosetas de folhas pendentes, mais densas no alto do quadro.
  const lower = (x: number) => { const pts = [[548, -14], [585, 26], [640, 62], [700, 96], [760, 108], [812, 80], [835, 40], [870, 40], [930, 66], [965, 72], [1010, 40], [1075, 26], [1120, 48], [1190, 38], [1260, 30], [1345, 8]]; for (let i = 1; i < pts.length; i++) if (x < pts[i][0]) { const t = (x - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]); return pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t; } return -20; };
  const twigs: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 560; i++) {
    const x = 535 + rand() * 830, low = lower(x), hang = Math.pow(rand(), .62), row = low - (1 - hang) * (low + 125), open = x > 822 && x < 1100, d = open ? D + 22 + rand() * 50 : D - 46 + rand() * 96;
    const c = spot(x, d); c.y = rise(row, d);
    const n = 7 + Math.floor(rand() * 5), sun = Math.pow(rand(), .7) * (d > D ? .75 : 1), ao = THREE.MathUtils.clamp(.42 + hang * .5 + rand() * .25 - (d > D + 20 ? .15 : 0), .2, 1), spin = rand() * 6.28;
    if (rand() < .4) twigs.push(tube([c.clone().add(V((rand() - .5) * 8, 14 + rand() * 10, -4)), c.clone().add(V((rand() - .5) * 2, 6, 0)), c], .45, 4, 4));
    for (let j = 0; j < n; j++) { const a = spin + j * 2.4, dir = V(Math.cos(a), -.35 - rand() * 1.1, Math.sin(a) * .8).normalize(); leafList.push({ p: c, dir, roll: (rand() - .5) * 1.5, s: .82 + rand() * .5, hue: Math.min(1, Math.max(0, .25 + rand() * .75 * sun)), sun: .25 + sun * .95, ao }); }
  }
  group.add(new THREE.Mesh(mergeGeometries(twigs)!, bark));
  // Mangas
  const fruit = new THREE.SphereGeometry(1, 20, 16), fp = fruit.getAttribute('position');
  for (let i = 0; i < fp.count; i++) { const y = fp.getY(i), s = 1 - .13 * y; fp.setXYZ(i, fp.getX(i) * s + .10 * y * y, y * 1.28, fp.getZ(i) * s); } fruit.computeVertexNormals();
  const skin = patch(new THREE.MeshStandardMaterial({ roughness: .42 }), { key: 'mango', color: '{float n=texture2D(tNoise,vRest.xy*.12).r,t=vRest.y*.42+vRest.x*-.25+n*.55+.18;vec3 c=mix(vec3(.80,.50,.055),vec3(.72,.085,.030),smoothstep(.35,.85,t));c=mix(c,vec3(.34,.42,.050),smoothstep(.32,.0,t));diffuseColor.rgb=c*(.9+.2*texture2D(tNoise,vRest.xy*.9).b);}', output: 'outgoingLight+=diffuseColor.rgb*.34;', sun: 'vec3(1.05)' });
  const stems: THREE.BufferGeometry[] = [];
  for (const [x, row, px, tilt] of [[887, 32, 19, .1], [1047, 17, 16, -.15], [687, 25, 15, .1], [646, 30, 17, .3], [755, 84, 15, -.2]] as const) {
    const d = D - 58, m = new THREE.Mesh(fruit, skin); m.position.copy(spot(x, d)); m.position.y = rise(row, d); m.scale.setScalar(px * depthOf(d) / FOCAL); m.rotation.z = tilt; group.add(m);
    stems.push(tube([m.position.clone().add(V(0, m.scale.y * 1.2, 0)), m.position.clone().add(V(1, 12, -2)), m.position.clone().add(V(-1, 26, -6))], .32, 6, 5));
  }
  group.add(new THREE.Mesh(mergeGeometries(stems)!, plain(0x6b5a26)));
  return group;
}

function bush(list: Leaf[], rand: () => number, px: number, row: number, rx: number, ry: number, d: number, count: number, size: number, bright: number) {
  const c = spot(px, d), k = depthOf(d) / FOCAL; c.y = rise(row, d);
  for (let i = 0; i < count; i++) {
    const a = rand() * 6.283, e = Math.acos(rand() * 2 - 1), q = Math.cbrt(rand()) , n = V(Math.sin(e) * Math.cos(a), Math.cos(e), Math.sin(e) * Math.sin(a)), p = c.clone().add(V(n.x * rx * k * q, n.y * ry * k * q, n.z * rx * k * .55 * q));
    if (p.y < .5) continue;
    const dir = n.clone().add(V((rand() - .5) * 1.4, -.5 - rand() * .6, (rand() - .5) * 1.2)).normalize(), lit = Math.max(0, n.y * .5 + .5) * rand();
    list.push({ p, dir, roll: rand() * 3, s: size * (.7 + rand() * .6), hue: .3 + rand() * .7, sun: bright * (.10 + lit * lit * 1.5), ao: .28 + .72 * q * (n.z > 0 ? 1 : .6) });
  }
}

function gate(a: THREE.Vector3, b: THREE.Vector3, h: number) {
  const l = a.distanceTo(b), metal = patch(new THREE.MeshStandardMaterial({ roughness: .62, metalness: .1 }), {
    key: 'gate', head: 'float gM;', color: `{vec2 p=vRest.xy;float rib=abs(fract(p.x/9.4)-.5),n=texture2D(tNoise,p/46.).r,m=texture2D(tNoise,p/15.).b,s=texture2D(tNoise,vec2(p.x/14.,p.y/150.)).b,b=texture2D(tNoise,p/27.+.4).r;
      vec3 c=mix(vec3(.060,.190,.180),vec3(.115,.300,.275),n)*(.75+.5*m);c=mix(c,vec3(.20,.36,.33),smoothstep(.56,.74,s)*.45);
      float rust=smoothstep(.615,.68,b*.7+m*.33+.10*smoothstep(12.,0.,p.y)+.03*smoothstep(.46,.5,rib));c=mix(c,mix(vec3(.115,.042,.020),vec3(.31,.118,.045),m),rust);
      c*=mix(.42,1.,smoothstep(.49,.44,rib));c*=mix(.55,1.,smoothstep(-1.,10.,p.y));gM=smoothstep(.49,.40,rib)*1.1+rust*.25*m;diffuseColor.rgb=c;}`,
    rough: 'roughnessFactor=.62;', normal: 'normal=bumpBy(normal,-vViewPosition,gM*2.7);' });
  const parts: THREE.BufferGeometry[] = [], box = (x: number, y: number, w: number, hh: number, t = 2.4, z = 1.2) => { const g = new THREE.BoxGeometry(w, hh, t); g.translate(x + w / 2, y + hh / 2, z); parts.push(g); };
  box(0, .8, l, h - .8, 1, 0);
  for (const s of [0, l / 2]) { box(s + .4, .8, 2.2, h); box(s + l / 2 - 2.6, .8, 2.2, h); }
  for (const y of [1.2, h * .50, h * .92]) box(0, y, l, 2.0, 2, 1);
  const mesh = new THREE.Mesh(mergeGeometries(parts)!, metal); mesh.position.copy(a); mesh.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x); return mesh;
}

function bicycle(R: number) {
  const group = new THREE.Group(), black: THREE.BufferGeometry[] = [], steel: THREE.BufferGeometry[] = [], paint: THREE.BufferGeometry[] = [];
  const w1 = V(-R * 1.40, R, 0), w2 = V(R * 1.40, R, 0), crank = V(R * .18, R * .92, 0), seat = V(R * .52, R * 2.18, 0), head = V(-R * .92, R * 2.14, 0), headLow = V(-R * 1.0, R * 1.80, 0);
  for (const w of [w1, w2]) {
    const t = new THREE.TorusGeometry(R * .95, R * .055, 8, 44); t.translate(w.x, w.y, 0); black.push(t);
    const rim = new THREE.TorusGeometry(R * .87, R * .028, 6, 44); rim.translate(w.x, w.y, 0); steel.push(rim);
    for (let i = 0; i < 18; i++) { const a = i / 18 * 6.283; steel.push(tube([w.clone().add(V(Math.cos(a + .35) * R * .06, Math.sin(a + .35) * R * .06, i % 2 ? .5 : -.5)), w.clone().add(V(Math.cos(a) * R * .87, Math.sin(a) * R * .87, 0))], R * .006, 1, 3)); }
    const f = new THREE.TorusGeometry(R * 1.05, R * .030, 5, 26, w === w1 ? 2.1 : 2.4); f.scale(1, 1, 2.2); f.rotateZ(w === w1 ? .9 : .35); f.translate(w.x, w.y, 0); black.push(f);
  }
  const f = R * .043;
  for (const [a, b, r] of [[headLow, crank, f * 1.15], [head, V(R * .49, R * 2.02, 0), f], [crank, seat, f], [headLow, head, f * 1.3]] as const) paint.push(tube([a, b], r, 1, 8));
  for (const z of [-1, 1]) { paint.push(tube([crank.clone().setZ(z * .7), w2.clone().setZ(z * .9)], f * .7, 1, 6), tube([V(R * .50, R * 2.02, z * .5), w2.clone().setZ(z * .9)], f * .6, 1, 6), tube([headLow.clone().setZ(z * .7), V(-R * 1.16, R * 1.4, z * .8), w1.clone().setZ(z * .8)], f * .75, 6, 6)); }
  steel.push(tube([head, V(-R * .88, R * 2.42, 0)], f * .8, 1, 6), tube([V(-R * .70, R * 2.44, -R * .42), V(-R * .92, R * 2.46, -R * .2), V(-R * .95, R * 2.44, 0), V(-R * .92, R * 2.46, R * .2), V(-R * .62, R * 2.40, R * .46)], f * .65, 14, 6), tube([seat, V(R * .56, R * 2.36, 0)], f * .7, 1, 6));
  black.push(tube([V(-R * .80, R * 2.45, R * .40), V(-R * .52, R * 2.38, R * .47)], f * 1.2, 2, 6), tube([V(-R * .84, R * 2.45, -R * .38), V(-R * .60, R * 2.43, -R * .44)], f * 1.2, 2, 6));
  const saddle = new THREE.SphereGeometry(1, 14, 8); saddle.scale(R * .30, R * .085, R * .15); saddle.translate(R * .58, R * 2.42, 0); black.push(saddle);
  // bagageiro, coroa, pedais e corrente
  for (const z of [-1, 1]) steel.push(tube([V(R * .60, R * 2.02, z * R * .1), V(R * 1.95, R * 2.06, z * R * .12)], f * .5, 1, 5), tube([V(R * 1.72, R * 2.05, z * R * .12), w2.clone().setZ(z * R * .09)], f * .4, 1, 5));
  for (let i = 0; i < 5; i++) steel.push(tube([V(R * (.8 + i * .26), R * 2.05, -R * .12), V(R * (.8 + i * .26), R * 2.05, R * .12)], f * .4, 1, 4));
  const ring = new THREE.TorusGeometry(R * .19, R * .022, 6, 22); ring.translate(crank.x, crank.y, R * .07); steel.push(ring);
  black.push(tube([crank.clone().add(V(0, R * .19, R * .07)), w2.clone().add(V(0, R * .07, R * .07))], f * .22, 1, 4), tube([crank.clone().add(V(0, -R * .19, R * .07)), w2.clone().add(V(0, -R * .07, R * .07))], f * .22, 1, 4));
  steel.push(tube([crank.clone().setZ(R * .1), crank.clone().add(V(R * .20, -R * .30, R * .12))], f * .55, 1, 5), tube([crank.clone().setZ(-R * .1), crank.clone().add(V(-R * .20, R * .30, -R * .12))], f * .55, 1, 5));
  for (const p of [V(R * .20, -R * .30, R * .20), V(-R * .20, R * .30, -R * .20)]) { const g = new THREE.BoxGeometry(R * .22, R * .05, R * .16); g.translate(crank.x + p.x, crank.y + p.y, p.z); black.push(g); }
  const strip = (l: THREE.BufferGeometry[]) => mergeGeometries(l.map(g => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); return n; }))!;
  group.add(new THREE.Mesh(strip(black), plain(0x17130f, { roughness: .7 })), new THREE.Mesh(strip(steel), plain(0x8b7d6d, { roughness: .38, metalness: .55 })), new THREE.Mesh(strip(paint), plain(0x7d1a16, { roughness: .35, metalness: .15 })));
  return group;
}

/** Meio-fio de concreto caiado em volta da área: devolve as burquinhas para o jogo. */
function curb() {
  const path = curbPath(2), h = CURB.height, w = CURB.width, b = .7, pos: number[] = [], uv: number[] = [], index: number[] = [];
  const profile: [out: number, y: number][] = [[0, -1], [.25, h - b], [.45, h - .25], [b + .3, h], [w - b, h - .05], [w - .1, h - b], [w, -1]];
  for (const p of path) for (const [out, y] of profile) { pos.push(p.x + p.nx * out, y, p.z + p.nz * out); uv.push(p.run, out + y); }
  const n = profile.length; for (let i = 0; i + 1 < path.length; i++) for (let k = 0; k + 1 < n; k++) { const a = i * n + k, c = a + n; index.push(a, a + 1, c, c, a + 1, c + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals();
  const total = path.at(-1)!.run, block = total / Math.round(total / 24);
  const concrete = patch(new THREE.MeshStandardMaterial({ roughness: .92, side: THREE.DoubleSide }), {
    key: 'curb', varyingHead: 'varying vec2 vRun;\n', vertex: 'vRun=uv;', head: 'varying vec2 vRun;float gC;',
    color: `{vec2 p=vec2(vRun.x,vRun.y*1.3);float cell=vRun.x/${block.toFixed(4)},id=fract(sin(floor(cell)*91.7)*437.5),e=min(fract(cell),1.-fract(cell))*${block.toFixed(3)};
      float n=texture2D(tNoise,p/38.+id).r,m=texture2D(tNoise,p/11.).b,l=texture2D(tNoise,p/19.+.3).a,joint=smoothstep(.10,.42,e+(m-.5)*.3);
      vec3 stone=mix(vec3(.20,.165,.135),vec3(.42,.36,.30),n*.6+m*.4)*(.85+.3*id);
      float paint=smoothstep(.36,.52,n*.55+m*.35+.12*id+.10*smoothstep(0.,4.,vRest.y))*(1.-.65*smoothstep(.55,.8,l));
      vec3 c=mix(stone,vec3(.74,.68,.59)*(.82+.3*m),paint);
      c=mix(vec3(.30,.155,.095)*(.7+.6*m),c,smoothstep(-.2,2.3,vRest.y+(n-.5)*2.4));c*=mix(.28,1.,joint);gC=joint*.9+m*.35+paint*.12;diffuseColor.rgb=c;}`,
    normal: 'normal=bumpBy(normal,-vViewPosition,gC*.35);' });
  const mesh = new THREE.Mesh(g, concrete); mesh.receiveShadow = true; mesh.frustumCulled = false; return mesh;
}

/** Folhas caídas do primeiro plano: pé da folha, giro e tamanho. */
export const LEAVES = ([[95, 604, .1, .62], [1553, 481, -.15, .80], [1612, 577, .25, .90], [1655, 441, .1, .85], [1602, 354, .3, .8], [1230, 860, 2.2, .55], [300, 545, 1.1, .6], [1480, 330, 2.8, .8], [210, 335, .6, .9]] as const).map(([px, py, turn, s]) => { const g = groundAt(px, py); return { x: g.x - 3 * s, z: g.z, turn, s }; });
/** Pedras, folhas secas e gravetos do primeiro plano. */
function litter(rand: () => number) {
  const group = new THREE.Group(), stoneMat = patch(new THREE.MeshStandardMaterial({ roughness: .85 }), { key: 'stone', varyingHead: 'varying vec2 vStone;\n', head: 'varying vec2 vStone;', vertex: 'vStone=instanceMatrix[3].xz;', color: '{float n=texture2D(tNoise,vPos.xz*.19).r,m=texture2D(tNoise,vPos.xy*.42).b;float id=fract(sin(dot(floor(vStone*7.),vec2(12.9,78.2)))*437.5);diffuseColor.rgb=mix(mix(vec3(.25,.215,.185),vec3(.46,.37,.29),id),vec3(.40,.235,.155),n*.55)*(.72+.55*m)*mix(.40,1.,smoothstep(-.6,.35,vRest.y));}' });
  const pebble = (detail: number) => { const ico = new THREE.IcosahedronGeometry(1, detail); ico.deleteAttribute('normal'); ico.deleteAttribute('uv'); const g = mergeVertices(ico), p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) p.setXYZ(i, ...stoneShape(p.getX(i), p.getY(i), p.getZ(i))); g.computeVertexNormals(); return g; };
  // Cascalho tem menos detalhe. A sombra delas é a mancha de `contacts()`, em ground.ts.
  const m = new THREE.Matrix4(), q = new THREE.Quaternion();
  for (const near of [true, false]) {
    const list = STONES.filter(s => s.size >= .3 === near), mesh = new THREE.InstancedMesh(pebble(near ? 3 : 1), stoneMat, list.length);
    list.forEach((s, i) => mesh.setMatrixAt(i, m.compose(V(s.x, s.y, s.z), q.setFromEuler(new THREE.Euler(...s.turn)), V(...STONE_SCALE).multiplyScalar(s.size))));
    mesh.receiveShadow = true; mesh.computeBoundingSphere(); group.add(mesh);
  }
  const leafMat = patch(new THREE.MeshStandardMaterial({ roughness: .7, side: THREE.DoubleSide }), { key: 'dry-leaf', color: '{float v=smoothstep(.10,.0,abs(vRest.z)),r=smoothstep(.06,.0,abs(fract((vRest.x-abs(vRest.z)*.8)*.9)-.5)-.02);float n=texture2D(tNoise,vPos.xz*.12).r;diffuseColor.rgb=mix(vec3(.10,.125,.028),vec3(.34,.20,.06),smoothstep(.35,.65,n+vColorMix*.5-.2))*(1.+.5*v+.12*r);}'.replace('vColorMix', '(fract(vPos.x*.013)-.3)'), output: 'outgoingLight+=diffuseColor.rgb*.10;' });
  const green = leafShape(6.4, 1.75, .28, 9);
  for (const { x, z, turn, s } of LEAVES) {
    const leaf = new THREE.Mesh(green, leafMat); leaf.scale.set(s, s, s); leaf.position.set(x, .55 * s + .5 + height(x + 3 * s, z), z); leaf.rotation.set(.12, turn, .1); leaf.castShadow = leaf.receiveShadow = true; group.add(leaf);
  }
  const g0 = groundAt(1248, 588), g1 = groundAt(1368, 594), rest = (t: number, y: number) => { const p = g0.clone().lerp(g1, t); return p.setY(height(p.x, p.z) + y); }, twig = tube([rest(0, .5), rest(.4, .75), rest(.7, .6), rest(1, .7)], .42, 14, 7), tm = new THREE.Mesh(twig, plain(0x9a7a5c)); // galho seco: afina e fecha nas pontas, com um nó
  { const p = twig.getAttribute('position'), ring = 8, c = new THREE.Vector3(), v = new THREE.Vector3(); for (let i = 0; i < 15; i++) { c.set(0, 0, 0); for (let j = 0; j < 7; j++) c.add(v.fromBufferAttribute(p, i * ring + j)); c.divideScalar(7); const t = i / 14, k = i % 14 ? .62 + .30 * t + .30 * Math.exp(-((t - .8) ** 2) * 90) : .08; for (let j = 0; j < ring; j++) { v.fromBufferAttribute(p, i * ring + j).sub(c).multiplyScalar(k).add(c); p.setXYZ(i * ring + j, v.x, v.y, v.z); } } twig.computeVertexNormals(); }
  tm.castShadow = tm.receiveShadow = true; group.add(tm);
  return group;
}
/** Capim ao pé dos muros. */
function tufts(rand: () => number) {
  const tuft: Leaf[] = [], blade = leafShape(7, .34, .55, 4);
  for (let i = 0; i < 620; i++) { const right = i < 330, t = rand(), g = groundAt(right ? 1005 + t * 700 : t * 430, right ? 221 + t * 20 : 226 - t * 12); const clump = Math.floor(t * 34); if ((clump * 7919) % 5 < 2) continue; tuft.push({ p: g.setY(0), dir: V((rand() - .5) * 1.1, 1, (rand() - .5) * .9).normalize(), roll: rand() * 6, s: .5 + rand() * .9, hue: .3 + rand() * .6, sun: .25 + rand() * .6, ao: .8 }); }
  return leaves(tuft, blade, leafMaterial());
}

/**
 * O outro lado da rua, visto quando o teco sai de lá do fundo. Montado de frente para a área e girado meia-volta em
 * torno de um ponto no meio dela, na escala do casario.
 */
function acrossTheStreet(rand: () => number, lite: boolean) {
  const group = new THREE.Group(), green: Leaf[] = [], at = (x: number, d: number) => V(x, 0, -d);
  const h = rise(-60, 186); // altura dos muros laterais, com que estes se encontram
  const shrub = (x: number, y: number, d: number, rx: number, ry: number, n: number, size: number, bright: number) => { for (let i = 0; i < n; i++) {
    const a = rand() * 6.283, e = Math.acos(rand() * 2 - 1), q = Math.cbrt(rand()), k = V(Math.sin(e) * Math.cos(a), Math.cos(e), Math.sin(e) * Math.sin(a)), p = V(x + k.x * rx * q, y + k.y * ry * q, -d + k.z * rx * .5 * q); if (p.y < 5) continue;
    const lit = Math.max(0, k.y * .5 + .5) * rand(); green.push({ p, dir: k.clone().add(V((rand() - .5) * 1.4, -.5 - rand() * .6, (rand() - .5) * 1.2)).normalize(), roll: rand() * 3, s: size * (.7 + rand() * .6), hue: .3 + rand() * .7, sun: bright * (.10 + lit * lit * 1.5), ao: .28 + .72 * q * (k.z > 0 ? 1 : .6) }); } };
  group.add(building(at(-205, 172), 128, 66, 92, 0xc7785a, [[.12, .40, .20, .32], [.44, .05, .17, .66, true], [.72, .40, .18, .32]], 120, .10));
  group.add(building(at(-62, 186), 104, 58, 84, 0x7fae9c, [[.10, .05, .20, .68, true], [.46, .40, .20, .30], [.76, .40, .16, .30]], 110));
  group.add(panel(at(42, 180), at(150, 172), 40, 44, wallMaterial('paint', 0xd8b46a), 6));
  group.add(gate(at(150, 172), at(206, 160), 47));
  group.add(panel(at(206, 160), at(300, 42), 50, h + 6, wallMaterial('brick'), 7), panel(at(-330, 72), at(-205, 172), h, 50, wallMaterial('plaster'), 7));
  group.add(building(at(70, 300), 110, 92, 122, 0xd9c08c, [[.2, .5, .2, .25], [.6, .5, .2, .25]], 120, -.05));
  const trunks = [tube([at(18, 232), at(20, 230).setY(48), at(14, 230).setY(96)], 3.6, 6, 7), tube([at(20, 230).setY(48), at(40, 228).setY(98)], 2.4, 4, 6), tube([at(246, 210), at(250, 208).setY(80)], 3, 4, 6), tube([at(-250, 210), at(-247, 210).setY(80)], 3, 4, 6)];
  for (const [x, h] of [[-72, 150], [176, 150]]) trunks.push(tube([at(x, 166), at(x, 166).setY(h)], 1.7, 1, 7), tube([at(x - 12, 166).setY(h - 9), at(x + 12, 166).setY(h - 9)], .8, 1, 4));
  for (const o of [-10, 0, 10]) trunks.push(tube([V(-72 + o, 141, -166), V(52 + o, 132, -166), V(176 + o, 141, -166)], .22, 10, 3));
  group.add(new THREE.Mesh(mergeGeometries(trunks)!, plain(0x4a3426)));
  const f = lite ? .7 : 1; for (const [x, y, d, rx, ry, n, size, b] of [[20, 112, 230, 58, 38, 760, 1.05, 1], [70, 96, 236, 40, 28, 360, 1, 1], [-28, 100, 240, 36, 28, 320, 1, .9], [110, 46, 190, 44, 14, 330, .8, 1.05], [250, 92, 208, 50, 36, 420, 1.05, .9], [-250, 92, 210, 52, 36, 420, 1.05, .8], [-140, 98, 300, 60, 34, 300, 1.2, .8]]) shrub(x, y, d, rx, ry, Math.round(n * f), size, b);
  const crown = leaves(green, leafShape(8.4, 1.7, .35, lite ? 2 : 4), leafMaterial()); group.add(crown);
  const tuft: Leaf[] = []; for (let i = 0; i < 260; i++) { const x = -200 + rand() * 400, d = (x < -70 ? 171 : x < 42 ? 185 : 176 - Math.max(0, x - 42) * .06); if (Math.floor(x / 13) % 3 === 0) continue; tuft.push({ p: V(x, -.1, -d + 1 + rand() * 3), dir: V((rand() - .5) * 1.1, 1, (rand() - .5) * .9).normalize(), roll: rand() * 6, s: .5 + rand() * .9, hue: .3 + rand() * .6, sun: .25 + rand() * .6, ao: .8 }); }
  const grass = leaves(tuft, leafShape(7, .34, .55, 4), leafMaterial()); group.add(grass);
  // morros também deste lado
  const ridge = hills(); ridge.scale.set(-1, 1.15, 1); group.add(ridge);
  join(group); group.rotation.y = Math.PI; group.position.set(0, 0, -62); return group;
}

export function createScenery(lite = false) {
  const world = new THREE.Group(), group = new THREE.Group(), rand = random(4177), mango: Leaf[] = [], garden: Leaf[] = [];
  // Tudo em `group` é ampliado e assentado na altura da calçada; céu, meio-fio e pedras ficam na escala da área.
  group.scale.setScalar(TOWN); group.position.y = CURB.height - .35; world.add(group, sky(), curb(), litter(rand));
  group.add(hills());
  // Lado esquerdo: muro de tijolo, jardim e casas
  group.add(panel(spot(-190, 205), spot(57, 262), rise(-60, 230), rise(-60, 250), wallMaterial('brick'), 7));
  group.add(panel(spot(50, 330), spot(405, 400), rise(60, 360), rise(112, 400), wallMaterial('plaster'), 5));
  group.add(house(398, 466, 415, 106, 84, 0xd6a03a, [[.40, .42, .30, .30], [.82, 0, .14, .62, true]], 62, .05));
  group.add(house(468, 562, 520, 121, 97, 0x8db6d2, [[.62, .02, .16, .62, true], [.22, .38, .18, .28], [.86, .36, .09, .28]], 80, .06));
  group.add(house(563, 597, 800, 166, 152, 0xa65a3c, [[.3, .3, .25, .35]], 160, .05));
  group.add(house(640, 668, 1500, 184, 176, 0xb98a5e, [], 200), house(676, 716, 1900, 186, 178, 0xc7a27c, [], 200));
  group.add(house(752, 800, 620, 138, 116, 0xc98a70, [[.18, .30, .16, .34], [.55, 0, .2, .55, true]], 190, -.06));
  group.add(panel(spot(796, 470), spot(905, 380), rise(168, 460), rise(150, 380), wallMaterial('paint', 0xcf9a35), 5));
  // Lado direito: muro, portão, pilar
  const w0 = spot(1000, 330), w1 = spot(1346, 226), g1 = spot(1634, 200), end = spot(1800, 186);
  group.add(panel(w0, w1, rise(96, 330), rise(28, 226), wallMaterial('plaster'), 7));
  const pillar = panel(w1.clone().add(V(-4, 0, 1)), w1.clone().add(V(1.5, 0, 0)), rise(14, 226), rise(14, 226), wallMaterial('plaster'), 6); group.add(pillar);
  group.add(gate(w1.clone().add(V(1.5, 0, 0)), g1, rise(4, 212)));
  group.add(panel(g1, end, rise(-30, 200), rise(-60, 186), wallMaterial('plaster'), 8));
  // Continuação dos muros para fora do quadro: nada de vazio quando a mira gira
  const h = rise(-60, 186), far = V(330, 0, 10), left = spot(-190, 205), back = V(-300, 0, -20);
  group.add(panel(end, far, h, h, wallMaterial('plaster'), 8), panel(back, left, h + 6, rise(-60, 230), wallMaterial('brick'), 7));
  // Bicicleta encostada
  const along = w1.clone().sub(w0).normalize(), bikeAt = spot(1212, 262), R = 37 * depthOf(258) / FOCAL, bike = bicycle(R);
  for (let t = 0; t < w0.distanceTo(w1); t += .5) { const p = w0.clone().addScaledVector(along, t).add(V(-along.z, 0, along.x).multiplyScalar(4.2)); if (p.x >= spot(1212, -p.z).x) { bikeAt.copy(p); break; } }
  bike.position.copy(bikeAt).setY(-.1); bike.scale.setScalar(.78); bike.rotation.set(-.10, -Math.atan2(along.z, along.x), 0, 'YXZ'); group.add(bike);
  // Postes e fios
  const poles: THREE.BufferGeometry[] = [], tops: THREE.Vector3[] = [];
  for (const [x, d, row, r] of [[559, 640, 60, 1.6], [615, 1000, 113, 1.8], [725, 1150, 112, 1.8], [650, 1900, 150, 2]] as const) { const p = spot(x, d), h = rise(row, d); poles.push(tube([p.clone().setY(-1), p.clone().setY(h)], r, 1, 7)); poles.push(tube([V(p.x - 11, h - 8, p.z), V(p.x + 11, h - 8, p.z)], .8, 1, 4)); tops.push(V(p.x, h - 7, p.z)); }
  const from = V(tops[0].x - 260, tops[0].y + 95, tops[0].z + 330);
  for (const o of [-9, 0, 9]) for (const [a, b] of [[from, tops[0]], [tops[0], tops[1]], [tops[1], tops[3]]]) { const m = a.clone().lerp(b, .5); m.y -= 7; poles.push(tube([a.clone().add(V(o, 0, 0)), m.add(V(o, 0, 0)), b.clone().add(V(o, 0, 0))], .22, 10, 3)); }
  group.add(new THREE.Mesh(mergeGeometries(poles)!, plain(0x4a3a30)));
  group.add(tree(rand, mango)); const across = acrossTheStreet(random(911), lite);
  // Jardim à esquerda e árvores ao fundo
  for (const [x, y, rx, ry, d, n, s, b] of [[95, 60, 90, 70, 300, 760, .92, .85], [205, 70, 95, 90, 330, 900, .85, 1.0], [320, 96, 74, 74, 350, 720, .75, 1.1], [385, 52, 52, 60, 345, 380, .7, 1.1], [90, 165, 62, 38, 275, 320, .85, .7], [180, 182, 60, 30, 300, 240, .7, .7], [265, 178, 60, 34, 320, 220, .7, .85], [345, 150, 40, 36, 360, 160, .7, 1.0]] as const) bush(garden, rand, x, y, rx, ry, d, n, s, b);
  const trunks: THREE.BufferGeometry[] = [];
  for (const [x, d, row] of [[343, 352, 120], [212, 322, 110], [262, 330, 120], [840, 520, 175], [612, 1050, 180], [722, 1200, 185]] as const) { const p = spot(x, d); trunks.push(tube([p.clone(), p.clone().add(V(1.5, rise(row, d) * .5, 0)), p.clone().add(V(-1, rise(row, d), 0))], 1.8 + d * .0012, 5, 7)); }
  group.add(new THREE.Mesh(mergeGeometries(trunks)!, plain(0x4a3020)));
  for (const [x, y, rx, ry, d, n, s, b] of [[836, 148, 46, 40, 520, 340, .95, 1.1], [612, 166, 30, 30, 1050, 260, 1.4, .9], [722, 178, 26, 24, 1200, 200, 1.5, .9], [580, 190, 22, 12, 900, 90, 1.3, .7], [1010, 60, 60, 60, 372, 260, .9, .6], [1160, 30, 90, 46, 372, 380, .95, 1.0], [1290, 14, 80, 34, 330, 300, .9, 1.1], [1500, -18, 130, 26, 262, 260, .8, 1.0]] as const) bush(garden, rand, x, y, rx, ry, d, n, s, b);
  // vasos
  const pot = new THREE.LatheGeometry([[0, 0], [5, 0], [6.8, 10], [7.4, 10.4], [7.4, 12], [6, 12]].map(([x, y]) => new THREE.Vector2(x, y)), 20), clay = plain(0x9a5233);
  for (const [x, d, s] of [[84, 268, .95], [272, 330, .8], [140, 280, .7]] as const) { const m = new THREE.Mesh(pot, clay); m.position.copy(spot(x, d)).setY(-.1); m.scale.setScalar(s); group.add(m); }
  const mat = leafMaterial();
  group.add(leaves(mango, leafShape(12.5, 1.65, .45, lite ? 4 : 5), mat, 120), leaves(garden, leafShape(7.6, 1.7, .35, lite ? 2 : 4), mat), tufts(rand));
  // Clarão do sol atravessando a copa
  const flare = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 u;void main(){u=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;void main(){float r=length(u)*2.;float g=pow(max(0.,1.-r),2.6);gl_FragColor=vec4(vec3(1.,.60,.24)*g*.26,1.);}' }));
  flare.position.copy(spot(400, 250)); flare.position.y = rise(28, 250); flare.scale.setScalar(330); flare.renderOrder = 5; group.add(flare);
  join(group); group.add(across);
  // nada aqui se mexe: as posições são calculadas uma vez, e não a cada quadro
  world.updateMatrixWorld(true); world.updateMatrixWorld = () => {}; return world;
}
