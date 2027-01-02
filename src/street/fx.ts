import * as THREE from 'three';
import { DAPPLE, shared, SUN } from './light.ts';
import { on } from './fx-keys.ts';

/** Direção horizontal para onde o sol empurra a sombra, e quanto ela anda por cm de altura. */
const FLAT = Math.hypot(SUN.x, SUN.z), AWAY = { x: -SUN.x / FLAT, z: -SUN.z / FLAT }, REACH = FLAT / SUN.y;

/** Curva de imagem e cor do sol. Sem a chave `sol`, os valores de 24/12. */
export const LOOK = on('sol')
  ? { tone: THREE.CustomToneMapping, exposure: 1.12, sun: '#ffc184', power: 3.9 }
  : { tone: THREE.ACESFilmicToneMapping, exposure: .84, sun: '#ffc894', power: 3.25 } as const;

/**
 * Curva Khronos Neutral, que não torce o laranja para o rosa como a ACES, com a cor um pouco contida antes dela (sem isso a
 * pele e a terra ficam cor de telha) e meio-tom separado: sombra puxada para o frio, sol para o dourado. O Three.js reserva `CustomToneMapping` para trocar a curva.
 Com `cor`, a sombra esfria mais.
 */
if (on('sol')) THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',
  `vec3 CustomToneMapping(vec3 color){float l=dot(color,vec3(.2126,.7152,.0722));
   return NeutralToneMapping(mix(vec3(l),color,.84)*${on('cor') ? 'mix(vec3(.91,1.02,1.08),vec3(1.02,1.,.94),smoothstep(.0,.38,l))' : 'mix(vec3(.99,1.01,1.03),vec3(1.02,1.02,.89),smoothstep(.0,.45,l))'});}`);

/** Retalho do chão, em raios da bolinha, coberto pela mancha de luz: ao longo do sol e de través. */
const SPOT = { from: -.5, to: 3.1, half: 1.3 }, PEAK = 9;
/**
 * Cáustica do vidro: raios de sol atravessam uma bolinha levemente ondulada (Snell na entrada e na saída, Fresnel) e a
 * textura guarda onde eles caem no chão. O sol não se mexe e tudo é medido em raios, então uma mancha serve para todas as
 * bolinhas. Guarda a raiz da luz; o branco vale `PEAK` vezes o sol direto.
 */
export function causticMap() {
  const w = 128, h = 96, n = 260, ior = 1.5, power = new Float32Array(w * h), sx = SUN.x, sy = SUN.y, sz = SUN.z;
  const ax = AWAY.z, az = -AWAY.x, bx = sy * az, by = sz * ax - sx * az, bz = -sy * ax; // base do disco de raios, de través ao sol
  const cell = (2 / n) ** 2 / ((SPOT.to - SPOT.from) / w * (SPOT.half * 2) / h * sy);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = (i + .5) / n * 2 - 1, b = (j + .5) / n * 2 - 1, rr = a * a + b * b; if (rr >= .99) continue; const up = Math.sqrt(1 - rr);
    const px = ax * a + bx * b + sx * up, py = by * b + sy * up, pz = az * a + bz * b + sz * up; // onde o raio, que viaja em -SUN, entra
    // vidro feito à mão: a face ondula de leve e a luz se junta em riscos
    let nx = px + .035 * Math.sin(5.1 * py + 2.3 * pz) + .016 * Math.sin(11 * pz + 4 * px), ny = py + .035 * Math.sin(4.3 * pz + 1.9 * px + 1) + .016 * Math.sin(9 * px), nz = pz + .035 * Math.sin(4.7 * px + 2.9 * py + 2); const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const c1 = Math.max(.05, nx * sx + ny * sy + nz * sz), c2 = Math.sqrt(1 - (1 - c1 * c1) / (ior * ior)), k = c1 / ior - c2;
    const tx = -sx / ior + k * nx, ty = -sy / ior + k * ny, tz = -sz / ior + k * nz, run = -2 * (px * tx + py * ty + pz * tz), ex = px + tx * run, ey = py + ty * run, ez = pz + tz * run;
    const c3 = ex * tx + ey * ty + ez * tz, q = 1 - ior * ior * (1 - c3 * c3); if (q <= 0) continue; const m = Math.sqrt(q) - ior * c3, ox = ior * tx + m * ex, oy = ior * ty + m * ey, oz = ior * tz + m * ez; if (oy > -.02) continue;
    const t = (1 + ey) / -oy, gx = ex + ox * t, gz = ez + oz * t, u = (gx * AWAY.x + gz * AWAY.z - SPOT.from) / (SPOT.to - SPOT.from) * w - .5, v = ((gx * -AWAY.z + gz * AWAY.x) / SPOT.half * .5 + .5) * h - .5, iu = Math.floor(u), iv = Math.floor(v);
    if (iu < 0 || iv < 0 || iu + 1 >= w || iv + 1 >= h) continue; const fu = u - iu, fv = v - iv, at = iv * w + iu, f = .04 + .96 * (1 - c1) ** 5, e = (1 - f) * (1 - f) * cell;
    power[at] += e * (1 - fu) * (1 - fv); power[at + 1] += e * fu * (1 - fv); power[at + w] += e * (1 - fu) * fv; power[at + w + 1] += e * fu * fv;
  }
  const soft = new Float32Array(w * h);
  for (let pass = 0; pass < 3; pass++) for (const [src, dst, step] of [[power, soft, 1], [soft, power, w]] as const) for (let p = w; p < w * h - w; p++) dst[p] = src[p - step] * .27 + src[p] * .46 + src[p + step] * .27;
  const data = new Uint8Array(w * h * 4); for (let p = 0; p < w * h; p++) { const x = p % w, rim = Math.min(1, Math.min(x, w - 1 - x, p / w, h - 1 - p / w) / 6); data.fill(Math.min(255, Math.sqrt(power[p] / PEAK) * 255 * rim), p * 4, p * 4 + 4); }
  const t = new THREE.DataTexture(data, w, h); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
/** Luz (em sóis) que o vidro entrega no ponto `q` do chão, medido em raios a partir do apoio; `h` é a folga entre vidro e chão. */
export const CAUSTIC = /* glsl */`uniform sampler2D tCaustic;
  float causticAt(vec2 q,float h){vec2 d=vec2(${AWAY.x.toFixed(5)},${AWAY.z.toFixed(5)});vec2 u=vec2((dot(q,d)-h*${REACH.toFixed(4)}+${(-SPOT.from).toFixed(2)})/${(SPOT.to - SPOT.from).toFixed(2)},dot(q,vec2(-d.y,d.x))/${(SPOT.half * 2).toFixed(2)}+.5);
    float c=textureLod(tCaustic,u,min(5.,log2(1.+5.*h))).r;return c*c*${PEAK.toFixed(1)};}
`;

/** Quadrado de frente para a câmera, uma instância por mancha. */
function quads(count: number) { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = count; return g; }

/** Terra levantada: nuvenzinha e grãos no estalo do dedo, na queda e no rastro da bolinha rápida. Só desenho; não toca na física. */
export class Dust {
  static readonly MAX = 120;
  readonly mesh: THREE.Mesh;
  private at = new Float32Array(Dust.MAX * 4); private kind = new Float32Array(Dust.MAX * 3);
  private live = Array.from({ length: Dust.MAX }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 1, life: 0, size: 0, grain: false, dark: 0, thick: 1, floor: 0 }));
  private next = 0; private seen = new Map<number, { x: number; y: number; z: number; vy: number; run: number }>(); private geometry = quads(Dust.MAX);
  constructor() {
    const g = this.geometry; g.setAttribute('at', new THREE.InstancedBufferAttribute(this.at, 4).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('kind', new THREE.InstancedBufferAttribute(this.kind, 3).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { ...shared },
      // puxada para perto do olho no valor do próprio raio: a nuvem não é cortada em linha reta pelo chão
      vertexShader: /* glsl */`attribute vec4 at;attribute vec3 kind;varying vec2 q;varying vec3 k;varying vec3 light;${DAPPLE}void main(){q=position.xy;k=kind;light=vec3(.34,.27,.24)+vec3(1.,.70,.42)*dappleAt(at.xyz)*.62;
        vec4 v=viewMatrix*vec4(at.xyz,1.);v.xy+=q*at.w;gl_Position=projectionMatrix*v;vec4 n=projectionMatrix*vec4(v.xy,v.z+at.w*1.3,1.);gl_Position.z=n.z/n.w*gl_Position.w;if(kind.x<=0.)gl_Position=vec4(2.,2.,2.,1.);}`,
      fragmentShader: /* glsl */`varying vec2 q;varying vec3 k;varying vec3 light;uniform sampler2D tNoise;void main(){float r=length(q);float a;vec3 c;
        if(k.y>.5){a=smoothstep(1.,.7,r)*k.x;c=vec3(.30,.18,.12)*k.z*(1.1+.5*q.y);}
        else{float n=texture2D(tNoise,q*.11+k.z).b*.5+texture2D(tNoise,q*.05+k.z*3.).r*.8;a=smoothstep(1.,.0,r+(n-.65)*1.5);a*=a*k.x;c=vec3(.56,.33,.205)*(.86+.3*n);}
        gl_FragColor=vec4(c*light,a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; this.mesh.visible = false;
  }
  private add(p: Partial<Dust['live'][number]>) { Object.assign(this.live[this.next], { age: 0, grain: false, dark: Math.random(), thick: 1 }, p); this.next = (this.next + 1) % Dust.MAX; this.mesh.visible = true; }
  /** `force` de 0 a 1; (dx, dz) é o rumo de quem levantou a terra. */
  burst(x: number, y: number, z: number, force: number, dx: number, dz: number) {
    const R = Math.random, puffs = 2 + Math.round(4 * force), grains = 3 + Math.round(9 * force);
    for (let i = 0; i < puffs; i++) { const a = R() * 6.28, v = (3 + 9 * R()) * (.4 + force); this.add({ x: x + (R() - .5) * 2 + dx * 5 * force * R(), y: y + .3, z: z + (R() - .5) * 2 + dz * 5 * force * R(), vx: Math.cos(a) * v + dx * 34 * force * R(), vz: Math.sin(a) * v + dz * 34 * force * R(), vy: 3 + 9 * R() * force, life: .55 + .55 * R(), size: 1.1 + 1.5 * force * R(), thick: 1.7, floor: y }); }
    for (let i = 0; i < grains; i++) { const a = R() * 6.28, v = 14 + 38 * R() * force; this.add({ grain: true, x, y: y + .1, z, vx: Math.cos(a) * v + dx * 40 * force * R(), vz: Math.sin(a) * v + dz * 40 * force * R(), vy: 30 + 85 * R() * (.35 + force), life: .5 + .3 * R(), size: .06 + .10 * R() * R(), dark: .7 + .9 * R(), floor: y }); }
  }
  /** Observa a posição desenhada de cada bolinha: caiu no chão ou corre rente a ele, levanta terra. */
  watch(id: number, p: THREE.Vector3, r: number, floor: number, dt: number) {
    const s = this.seen.get(id); if (!s || dt <= 0) { this.seen.set(id, { x: p.x, y: p.y, z: p.z, vy: 0, run: 0 }); return; }
    const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz), v = d / dt, vy = (p.y - s.y) / dt, near = p.y - r - floor < .35; if (d > 60) { this.seen.delete(id); return; }
    if (near && s.vy < -35 && vy > s.vy * .4) this.burst(p.x, floor, p.z, Math.min(1, -s.vy / 260), dx / (d || 1), dz / (d || 1));
    // rastro: um tufo a cada 2 cm andados, espalhado no trecho do quadro para não virar pontilhado
    s.run = near && v > 90 ? s.run + d : 0; for (let back = 0; s.run > 2; s.run -= 2, back += 2) {
      const f = Math.min(1, v / 600), q = r + back + Math.random() * 1.4, R = Math.random; this.add({ x: p.x - dx / d * q + (R() - .5) * r, y: floor + .2, z: p.z - dz / d * q + (R() - .5) * r, vx: dx / d * v * .06 * R() + (R() - .5) * 5, vz: dz / d * v * .06 * R() + (R() - .5) * 5, vy: 1 + 5 * R(), life: (.16 + .34 * R()) * (.5 + f), size: .4 + .9 * f * R(), floor });
    }
    s.x = p.x; s.y = p.y; s.z = p.z; s.vy = vy;
  }
  /** O dedo estala: agachado, a mão encostada no chão levanta terra logo à frente dela. */
  flick(up: boolean, x: number, y: number, z: number, power: number, angle: number) { this.seen.clear(); if (!up) this.burst(x + 9 * Math.sin(angle), y, z - 9 * Math.cos(angle), .25 + .5 * power, Math.sin(angle), -Math.cos(angle)); }
  /** Avança e devolve se ainda há terra no ar. */
  tick(dt: number) {
    if (!this.mesh.visible) return false; let alive = false;
    this.live.forEach((p, i) => {
      if (p.age < p.life) {
        p.age += dt; const drag = p.grain ? 0 : Math.exp(-dt * 3.5); if (p.grain) { p.vy -= 981 * dt; if (p.y < p.floor) { p.y = p.floor; p.vx = p.vz = 0; p.vy = 0; } } else { p.vx *= drag; p.vz *= drag; p.vy *= drag; }
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      }
      const t = Math.min(1, p.age / (p.life || 1)), show = p.life > 0 && t < 1; alive ||= show;
      this.at.set([p.x, p.y, p.z, p.grain ? p.size : p.size * (1 + 2.6 * Math.sqrt(t))], i * 4); this.kind.set([show ? p.grain ? Math.min(1, (1 - t) * 5) : .30 * p.thick * (1 - t) ** 1.4 * Math.min(1, t * 14 + .2) : 0, +p.grain, p.dark], i * 3);
    });
    this.geometry.getAttribute('at').needsUpdate = this.geometry.getAttribute('kind').needsUpdate = true; this.mesh.visible = alive; return true;
  }
}

/**
 * Rastro da bolinha rápida: uma fita de frente para a câmera pelos últimos centésimos do caminho desenhado, com a cor do vidro
 * e um risco de luz no meio. Só desenho: lê a posição que já ia para a tela.
 */
export class Trail {
  static readonly BALLS = 6; static readonly KNOTS = 9; static readonly SPAN = .07;
  readonly mesh: THREE.Mesh;
  private at: THREE.BufferAttribute; private way: THREE.BufferAttribute; private look: THREE.BufferAttribute; private tone: THREE.BufferAttribute;
  private paths = new Map<number, { p: THREE.Vector3; t: number }[]>(); private used = 0; private clock = 0;
  constructor() {
    const { BALLS, KNOTS } = Trail, n = BALLS * KNOTS * 2, g = new THREE.BufferGeometry(), index: number[] = [], make = (size: number) => new THREE.BufferAttribute(new Float32Array(n * size), size).setUsage(THREE.DynamicDrawUsage);
    for (let b = 0; b < BALLS; b++) for (let k = 0; k < KNOTS - 1; k++) { const i = (b * KNOTS + k) * 2; index.push(i, i + 1, i + 2, i + 2, i + 1, i + 3); }
    g.setAttribute('position', this.at = make(3)); g.setAttribute('way', this.way = make(3)); g.setAttribute('look', this.look = make(4)); g.setAttribute('tone', this.tone = make(3)); g.setIndex(index);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      // look: lado (-1 ou 1), quanto falta para o fim da fita, raio e força
      vertexShader: `attribute vec3 way;attribute vec4 look;attribute vec3 tone;varying vec4 k;varying vec3 c;void main(){k=look;c=tone;vec3 eye=cameraPosition-position,s=cross(way,eye);float l=length(s);
        vec3 p=position+(l>1e-4?s/l:vec3(0.))*look.x*look.z*(.25+.72*look.y);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: `varying vec4 k;varying vec3 c;void main(){float side=1.-k.x*k.x,fade=k.y*k.y*smoothstep(1.,.80,k.y)*k.w,a=.50*side*fade,core=pow(side,7.)*fade;
        gl_FragColor=vec4(c*1.25+vec3(1.,.92,.78)*core*.40/max(a,.02),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor=vec4(gl_FragColor.rgb*a,a);}`,
    })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.mesh.visible = false;
  }
  clear() { this.paths.clear(); this.mesh.visible = false; }
  /** Chamar uma vez por quadro, antes das bolinhas dele. */
  begin(dt: number) { this.clock += dt; this.used = 0; }
  watch(id: number, p: THREE.Vector3, r: number, color: THREE.Color) {
    const { BALLS, KNOTS, SPAN } = Trail, now = this.clock; let path = this.paths.get(id); if (!path) this.paths.set(id, path = []);
    path.unshift({ p: p.clone(), t: now }); while (path.length > 2 && path[path.length - 2].t < now - SPAN) path.pop(); if (path.length < 2 || this.used >= BALLS) return;
    const a = path[0], b = path[1], v = a.p.distanceTo(b.p) / Math.max(1e-3, a.t - b.t), power = THREE.MathUtils.smoothstep(v, 90, 420); if (power <= 0) return;
    // nós em tempos iguais, para a fita não depender de quantos quadros o celular faz
    let at = 0; const base = this.used++ * KNOTS, q = new THREE.Vector3(), way = new THREE.Vector3(), grey = Math.min(color.r, color.g, color.b) * .7, luma = Math.max(.12, Math.max(color.r, color.g, color.b) - grey), ink = [color.r, color.g, color.b].map(v => (v - grey) / luma * .7);
    for (let k = 0; k < KNOTS; k++) {
      const t = Math.max(path[path.length - 1].t, now - SPAN * k / (KNOTS - 1)); while (at < path.length - 2 && path[at + 1].t > t) at++; const x = path[at], y = path[at + 1];
      q.lerpVectors(x.p, y.p, THREE.MathUtils.clamp((x.t - t) / Math.max(1e-4, x.t - y.t), 0, 1)); if (x.p.distanceToSquared(y.p) > 1e-6) way.subVectors(x.p, y.p).normalize();
      for (let s = 0; s < 2; s++) { const i = (base + k) * 2 + s; this.at.setXYZ(i, q.x, q.y, q.z); this.way.setXYZ(i, way.x, way.y, way.z); this.look.setXYZW(i, s * 2 - 1, 1 - k / (KNOTS - 1), r, power); this.tone.setXYZ(i, ink[0], ink[1], ink[2]); }
    }
  }
  end() { this.mesh.visible = this.used > 0; if (!this.used) return; this.mesh.geometry.setDrawRange(0, this.used * (Trail.KNOTS - 1) * 6); for (const a of [this.at, this.way, this.look, this.tone]) a.needsUpdate = true; }
}

/** Fachos de sol que passam pela copa, ao fundo: [x, z, largura, altura, força], em cm. Parados, numa só chamada de desenho. */
export const SHAFTS = [[-95, -560, 20, 330, .7], [-40, -610, 34, 360, 1], [35, -540, 16, 330, .8], [95, -600, 40, 380, 1], [165, -560, 18, 340, .8], [235, -620, 36, 380, .9]] as const;
export function sunShafts() {
  const g = quads(SHAFTS.length); g.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(SHAFTS.flatMap(([x, z, w, h]) => [x, z, w, h])), 4)); g.setAttribute('force', new THREE.InstancedBufferAttribute(new Float32Array(SHAFTS.map(s => s[4])), 1));
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...shared },
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor, // clareia o tronco e o muro sem estourar o céu
    vertexShader: `attribute vec4 at;attribute float force;uniform vec3 sunDir;varying vec2 q;varying vec2 w;varying float f;void main(){q=vec2(position.x,position.y*.5+.5);
      vec3 p=vec3(at.x,0.,at.y)+sunDir*(q.y*at.w/sunDir.y),s=normalize(cross(sunDir,cameraPosition-p));p+=s*position.x*at.z*mix(1.,.55,q.y);w=vec2(position.x*at.z+at.x*3.,p.y);
      f=force*smoothstep(150.,420.,distance(cameraPosition.xz,at.xy));gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader: `varying vec2 q;varying vec2 w;varying float f;uniform float air;uniform sampler2D tNoise;void main(){float e=1.-q.x*q.x,n=texture2D(tNoise,vec2(w.x*.006,w.y*.0006)).r,dust=texture2D(tNoise,w*.0035).b;
      ${on('boia') ? '// o pó faz nuvem dentro do facho, e a brisa a leva devagar\n      float cloud=texture2D(tNoise,w*vec2(.0017,.0011)+vec2(air*.0016,-air*.0007)).r*.7+texture2D(tNoise,w*vec2(.0042,.0026)+vec2(air*.003,air*.001)).r*.3;dust=mix(-.35,1.5,smoothstep(.25,.75,cloud));' : ''}
      float a=e*e*smoothstep(.0,.22,q.y)*smoothstep(1.,.45,q.y)*(.45+1.1*n)*(.75+.5*dust)*f;gl_FragColor=vec4(vec3(1.,.76,.46)*a*.42,1.);}`,
  })); mesh.frustumCulled = false; mesh.renderOrder = 2; return mesh;
}

/** Força de uma batida, de 0 a 1, a partir da velocidade em m/s. Toque leve não faz nada. */
export const punch = (speed: number) => THREE.MathUtils.clamp((speed - .5) / 3.2, 0, 1);
/** Bolinha como está na tela; `v` é a velocidade em m/s. */
type Seen = { p: THREE.Vector3; r: number; tint: THREE.Color; v: number };
/**
 * A batida: clarão curto no ponto do choque e cacos de luz com a cor dos dois vidros; anel dourado na bolinha que sai do círculo.
 * Só desenho: o Round diz que houve choque e com que força, e o lugar sai das posições que já iam para a tela.
 */
export class Spark {
  static readonly MAX = 56;
  readonly mesh: THREE.Mesh;
  private at = new Float32Array(Spark.MAX * 4); private dir = new Float32Array(Spark.MAX * 4); private ink = new Float32Array(Spark.MAX * 4);
  private live = Array.from({ length: Spark.MAX }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), c: new THREE.Color(), kind: 0, size: 0, age: 1, life: 0, power: 0, floor: 0 }));
  private next = 0; private geometry = quads(Spark.MAX);
  constructor() {
    const g = this.geometry; for (const [name, array] of [['at', this.at], ['dir', this.dir], ['ink', this.ink]] as const) g.setAttribute(name, new THREE.InstancedBufferAttribute(array, 4).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor,
      // dir: rumo na tela do caco e o tipo (0 clarão, 1 caco, 2 anel); puxado para o olho, para o vidro não cortar o clarão ao meio
      vertexShader: `attribute vec4 at;attribute vec4 dir;attribute vec4 ink;varying vec2 q;varying vec4 k;varying float t;void main(){q=position.xy;k=ink;t=dir.w;vec4 v=viewMatrix*vec4(at.xyz,1.);
        if(t>.5&&t<1.5){vec3 d=(viewMatrix*vec4(dir.xyz,0.)).xyz;float l=length(d.xy);vec2 a=l>1e-3?d.xy/l:vec2(1.,0.);v.xy+=a*q.x*at.w*(.35+min(1.5,l*.015))+vec2(-a.y,a.x)*q.y*at.w*.34;}else v.xy+=q*at.w;
        gl_Position=projectionMatrix*v;vec4 n=projectionMatrix*vec4(v.xy,v.z+2.6,1.);gl_Position.z=n.z/n.w*gl_Position.w;if(ink.a<=0.)gl_Position=vec4(2.,2.,2.,1.);}`,
      fragmentShader: `varying vec2 q;varying vec4 k;varying float t;void main(){float r=length(q),a;vec3 c=k.rgb;
        if(t<.5){float core=pow(max(0.,1.-r),3.),ray=max(0.,1.-r)*(exp(-abs(q.x+q.y*.35)*17.)+exp(-abs(q.y-q.x*.35)*17.));a=core*1.3+ray*.75;c=mix(c,vec3(1.,.95,.84),min(1.,core*2.4+.35));}
        else if(t<1.5){a=pow(max(0.,1.-q.y*q.y),2.)*(1.-q.x*q.x);c=mix(c,vec3(1.,.96,.88),a*.6);}
        else a=exp(-pow((r-.78)*9.,2.))*.8;
        gl_FragColor=vec4(clamp(c*a*k.a,0.,1.),1.);}`,
    })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.visible = false;
  }
  private add(kind: number, p: THREE.Vector3, c: THREE.Color, size: number, life: number, power: number, v?: THREE.Vector3, floor = -1e3) {
    const s = this.live[this.next]; this.next = (this.next + 1) % Spark.MAX; s.p.copy(p); s.c.copy(c); s.v.copy(v ?? ZERO); Object.assign(s, { kind, size, life, power, floor, age: 0 }); this.mesh.visible = true;
  }
  /** O par que bateu: quase encostado e em movimento. Num bolo, as que já estavam coladas e paradas não contam como batida. */
  static touch(balls: Seen[]) {
    let best = Infinity, hit: { a: Seen; b: Seen; p: THREE.Vector3 } | undefined;
    for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) { const a = balls[i], b = balls[j], gap = a.p.distanceTo(b.p) - a.r - b.r, score = gap - 1.5 * (a.v + b.v); if (gap < 3 + STRIDE * (a.v + b.v) && score < best) { best = score; hit = { a, b, p: a.p.clone().lerp(b.p, a.r / (a.r + b.r)) }; } }
    return hit;
  }
  glass(balls: Seen[], force: number) {
    const hit = Spark.touch(balls); if (!hit || force <= 0) return; const R = Math.random, floor = Math.min(hit.a.p.y - hit.a.r, hit.b.p.y - hit.b.r), v = new THREE.Vector3();
    this.add(0, hit.p, WARM, 3 + 6.5 * force, .11 + .09 * force, .55 + .45 * force);
    for (let i = 0, n = 3 + Math.round(10 * force); i < n; i++) { const a = R() * 6.283, s = (40 + 120 * R()) * (.45 + .65 * force); this.add(1, hit.p, i % 3 ? (i % 2 ? hit.a.tint : hit.b.tint) : WARM, .55 + .75 * R() * (.5 + force), .16 + .24 * R(), .95, v.set(Math.cos(a) * s, (30 + 85 * R()) * (.4 + .8 * force), Math.sin(a) * s), floor); }
  }
  /** Saiu do círculo: anel e uma pitada de luz na cor dela. */
  out(ball: Seen) { const v = new THREE.Vector3(), R = Math.random; this.add(2, ball.p, WARM, ball.r * 3.4, .42, .8); for (let i = 0; i < 6; i++) { const a = R() * 6.283, s = 25 + 30 * R(); this.add(1, ball.p, i % 2 ? ball.tint : WARM, .6, .3 + .2 * R(), .9, v.set(Math.cos(a) * s, 70 + 50 * R(), Math.sin(a) * s), ball.p.y - ball.r); } }
  /** Avança e devolve se ainda há luz no ar. */
  tick(dt: number) {
    if (!this.mesh.visible) return false; let alive = false;
    this.live.forEach((s, i) => {
      if (s.age < s.life) { s.age += dt; if (s.kind === 1) { s.v.y -= 620 * dt; s.p.addScaledVector(s.v, dt); if (s.p.y < s.floor) { s.p.y = s.floor; s.v.y *= -.35; } } }
      const t = s.life ? Math.min(1, s.age / s.life) : 1, show = t < 1; alive ||= show;
      this.at.set([s.p.x, s.p.y, s.p.z, s.kind === 2 ? s.size * (.45 + .75 * Math.sqrt(t)) : s.kind ? s.size : s.size * (.7 + .45 * t)], i * 4); this.dir.set([s.v.x, s.v.y, s.v.z, s.kind], i * 4); this.ink.set([s.c.r, s.c.g, s.c.b, show ? s.power * (1 - t) ** (s.kind ? 1.1 : 1.6) : 0], i * 4);
    });
    for (const name of ['at', 'dir', 'ink']) this.geometry.getAttribute(name).needsUpdate = true; this.mesh.visible = alive; return true;
  }
}
/** Quanto 1 m/s anda num passo da física, em cm: a folga entre as duas logo depois do choque. */
const STRIDE = 100 / 240;
const ZERO = new THREE.Vector3(), WARM = new THREE.Color(1, .84, .55);
/** Mola amortecida depois do teco ou da batida: começa em zero, vai, volta e para. `t` em segundos. */
export const spring = (t: number, speed = 27, drag = 8) => t <= 0 || t > .9 ? 0 : Math.exp(-t * drag) * Math.sin(t * speed);
