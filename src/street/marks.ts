/** O que fica na terra e no ar, só desenho: o risco que a bolinha deixa no pó e a poeira boiando no sol. */
import * as THREE from 'three';
import { height } from './field.ts';
import { SHAFTS } from './fx.ts';
import { DAPPLE, shared, SUN } from './light.ts';

const FLAT = Math.hypot(SUN.x, SUN.z), SX = SUN.x / FLAT, SZ = SUN.z / FLAT, STEP = 1.4;
/**
 * Sulco raso que a bolinha deixa ao rolar e a covinha onde ela cai. Uma só malha, que dá a volta: o risco mais antigo some
 * aos poucos para o novo entrar. Lê a posição que já ia para a tela; a física não sabe que ele existe.
 */
export class Marks {
  static readonly MAX = 1200;
  readonly mesh: THREE.Mesh; /** Trechos riscados desde o começo da partida. */ count = 0;
  private pos: THREE.BufferAttribute; private look: THREE.BufferAttribute; private born: THREE.BufferAttribute; private head = { value: 0 };
  private seen = new Map<number, { x: number; z: number; low: boolean; fell: number; edge?: number[] }>(); private match = NaN;
  constructor() {
    const n = Marks.MAX * 4, g = new THREE.BufferGeometry(), index: number[] = [], make = (size: number) => new THREE.BufferAttribute(new Float32Array(n * size), size).setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < n; i += 4) index.push(i, i + 2, i + 1, i + 1, i + 2, i + 3);
    g.setAttribute('position', this.pos = make(3)); g.setAttribute('look', this.look = make(4)); g.setAttribute('born', this.born = make(1)); g.setIndex(index); g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { ...shared, head: this.head },
      // cinza médio não muda nada, mais escuro escurece e mais claro clareia a terra que já está desenhada
      blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor,
      // look: lugar no quadrado (de través e ao longo), quanto a borda olha para o sol, força (negativa na covinha)
      vertexShader: `attribute vec4 look;attribute float born;uniform float head;varying vec4 k;varying vec3 vPos;varying float f;void main(){k=look;vPos=position;f=1.-smoothstep(${(Marks.MAX * .6).toFixed(1)},${(Marks.MAX - 4).toFixed(1)},head-born);gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec4 k;varying vec3 vPos;varying float f;uniform sampler2D tNoise;${DAPPLE}void main(){
        vec2 n=texture2D(tNoise,vPos.xz/7.).rb-.5;float patchy=texture2D(tNoise,vPos.xz/41.).b;float dent=step(k.w,0.),u,tilt;
        if(dent>.5){u=length(k.xy);tilt=u>.001?dot(k.xy/u,normalize(sunDir.xz)):0.;}else{u=abs(k.x+n.x*.3);tilt=sign(k.x)*k.z;}
        // fundo liso e escuro, beirada de pó solto; a beirada virada para o sol acende e a outra apaga
        float a=abs(k.w)*f*smoothstep(1.,.82,u)*(.50+.9*n.y+.55*patchy),low=exp(-u*u*6.),rim=exp(-pow((u-.66)*5.,2.)),sun=clamp(dappleAt(vPos)*.45,.15,1.);
        float v=-.30*low+rim*(.10+.42*tilt*sun)-.34*tilt*sun*low*min(1.,u*3.);gl_FragColor=vec4(vec3(.5)+vec3(.5,.48,.45)*v*a,1.);}`,
    })); this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  /** Partida nova, terra alisada. A mesma partida recarregada da sala mantém os riscos. */
  ground(match: number) { if (match === this.match) return; this.match = match; this.count = 0; this.mesh.visible = false; this.mesh.geometry.setDrawRange(0, 0); this.lift(); }
  /** Começa um teco: ninguém liga o ponto de agora ao do teco passado. */
  lift() { this.seen.clear(); }
  private quad(p: number[], look: number[][]) {
    const at = this.count++ % Marks.MAX, i = at * 4; for (let k = 0; k < 4; k++) { const x = p[k * 2], z = p[k * 2 + 1]; this.pos.setXYZ(i + k, x, height(x, z) + .04, z); this.look.setXYZW(i + k, look[k][0], look[k][1], look[k][2], look[k][3]); this.born.setX(i + k, this.count); }
    for (const a of [this.pos, this.look, this.born]) { a.addUpdateRange(i * a.itemSize, 4 * a.itemSize); a.needsUpdate = true; } this.head.value = this.count; this.mesh.geometry.setDrawRange(0, Math.min(this.count, Marks.MAX) * 6); this.mesh.visible = true;
  }
  watch(id: number, p: { x: number; y: number; z: number }, r: number) {
    const gap = p.y - r - height(p.x, p.z), low = gap < .22, s = this.seen.get(id); if (!s) { this.seen.set(id, { x: p.x, z: p.z, low, fell: Math.max(0, gap) }); return; }
    let dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz); if (d > 90) { this.seen.delete(id); return; }
    if (!low) { s.fell = Math.max(s.fell, gap); Object.assign(s, { x: p.x, z: p.z, low, edge: undefined }); return; }
    if (!s.low) { // caiu: covinha do tamanho da queda
      const size = r * (.75 + Math.min(.6, s.fell * .05)), force = Math.min(1, .35 + s.fell * .05); if (s.fell > .8) this.quad([p.x - size, p.z - size, p.x + size, p.z - size, p.x - size, p.z + size, p.x + size, p.z + size], [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([u, v]) => [u, v, 0, -force]));
      Object.assign(s, { x: p.x, z: p.z, low, fell: 0, edge: undefined }); return;
    }
    if (d < STEP) return; dx /= d; dz /= d; const half = r * .62, side = -dz * SX + dx * SZ, force = .68 + .25 * Math.min(1, r / 2);
    // o quadro lento anda vários passos de uma vez: o risco segue o relevo mesmo assim
    for (; d >= STEP; d -= STEP) { s.x += dx * STEP; s.z += dz * STEP; const edge = [s.x + dz * half, s.z - dx * half, s.x - dz * half, s.z + dx * half], from = s.edge ?? [edge[0] - dx * STEP, edge[1] - dz * STEP, edge[2] - dx * STEP, edge[3] - dz * STEP]; this.quad([...from, ...edge], [[-1, 0], [1, 0], [-1, 1], [1, 1]].map(([u, v]) => [u, v, side, force])); s.edge = edge; }
  }
}

/** Poeira boiando: pontinhos que sobem e descem devagar dentro dos fachos, ao fundo, e nas manchas de sol sobre a rua. Só acendem onde bate luz. */
export class Motes {
  static readonly COUNT = 165;
  readonly mesh: THREE.Points; private time = { value: 0 }; private scale = { value: 1 };
  constructor() {
    const n = Motes.COUNT, at = new Float32Array(n * 3), life = new Float32Array(n * 3); let a = 77; const r = () => (a = a * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < n; i++) {
      const inside = i % 5 < 3, [x, z, w] = SHAFTS[i % SHAFTS.length], y = inside ? 12 + 190 * r() * r() : 5 + 48 * r(), side = (r() + r() - 1) * w * .8;
      // no facho, o ponto acompanha a inclinação da luz; na rua, qualquer lugar entre a linha e o meio-fio
      at.set(inside ? [x + SUN.x / SUN.y * y + side * SZ, y, z + SUN.z / SUN.y * y - side * SX] : [(r() - .5) * 170, y, -60 - 300 * r()], i * 3); life.set([r() * 6.283, .5 + .8 * r(), +inside], i * 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(at, 3)); g.setAttribute('life', new THREE.BufferAttribute(life, 3));
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor, uniforms: { ...shared, time: this.time, scale: this.scale },
      vertexShader: `attribute vec3 life;uniform float time;uniform float scale;varying float f;${DAPPLE}void main(){float t=time*life.y+life.x*9.;
        vec3 p=position+vec3(sin(t*.31+life.x)*5.+sin(t*.83)*1.4,sin(t*.23+life.x*2.)*4.+sin(t*.71)*1.1,cos(t*.27+life.x*3.)*5.);vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;
        float size=scale*(.55+.5*life.y)*mix(.85,2.2,life.z)/-v.z;gl_PointSize=clamp(size,2.6,11.);
        // gira e pisca conforme pega a luz; perto do olho some, para não virar mancha
        f=mix(smoothstep(.6,1.5,dappleAt(p)),1.,life.z)*(.45+.55*pow(.5+.5*sin(t*1.3+life.x*5.),2.))*smoothstep(50.,110.,-v.z)*min(1.,size/2.6+.3);}`,
      fragmentShader: 'varying float f;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vec3(1.,.86,.60)*(pow(max(0.,1.-r),2.)*.55+smoothstep(.62,.2,r)*.6)*f,1.);}',
    })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2;
  }
  /** `pixels`: altura da imagem, em pontos da tela; o tamanho do pontinho acompanha a lente. */
  tick(dt: number, pixels: number, fov: number) { this.time.value += dt; this.scale.value = pixels / (2 * Math.tan(fov * Math.PI / 360)); }
}
/**
 * Quando redesenhar só por causa da poeira. A tela parada não gasta bateria, então o ar se mexe devagar, a uns 15 quadros por
 * segundo, por pouco tempo depois do último toque, e desiste no aparelho que não dá conta.
 */
export class Breath {
  static readonly REST = 25_000; static readonly GAP = 64;
  private last = 0; private drawn = 0; private mine = false; private heavy = 0;
  /** Mexeram na tela. */ touch(now: number) { this.last = now; }
  due(now: number, passed: number) { if (this.mine && passed > .045) this.heavy++; else if (this.mine) this.heavy = Math.max(0, this.heavy - .2); this.mine = false; return this.heavy < 3 && now - this.last < Breath.REST && now - this.drawn >= Breath.GAP; }
  /** Houve desenho; `own` quando foi só pela poeira. */
  did(now: number, own: boolean) { this.drawn = now; this.mine = own; }
}
