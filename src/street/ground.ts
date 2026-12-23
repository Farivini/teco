import * as THREE from 'three';
import type { Baked } from './bake.ts';
import { ARENA, CELL, CURB, height, LINE, RING, slope } from './field.ts';
import { MAX_MARBLES, patch } from './light.ts';

const TILE = 47;

/** Sombra, luz focada pelo vidro e contato das burquinhas, calculados analiticamente no chão. */
const MARBLES = /* glsl */`
  uniform vec4 marbles[${MAX_MARBLES}];uniform vec3 glass[${MAX_MARBLES}];uniform int marbleCount;
  vec3 marbleSun(vec3 p){vec3 c=vec3(1.);for(int i=0;i<${MAX_MARBLES};i++){if(i>=marbleCount)break;vec4 m=marbles[i];vec3 d=m.xyz-p;float t=dot(d,sunDir);if(t<-m.w||dot(d,d)>m.w*m.w*30.)continue;
      vec3 off=d-sunDir*t;float l=length(off)/m.w,soft=.10+.045*max(0.,t)/m.w;float s=1.-smoothstep(1.-soft,1.+soft,l);
      // foco: mancha brilhante e colorida dentro da sombra
      vec2 q=(p.xz-m.xz)/m.w+sunDir.xz/length(sunDir.xz)*.95;float along=dot(q,sunDir.xz/length(sunDir.xz)),across=dot(q,vec2(-sunDir.z,sunDir.x)/length(sunDir.xz));
      float hot=exp(-(along*along*7.+across*across*16.)),wide=exp(-(along*along*2.2+across*across*4.5));
      float arc=exp(-pow((l-.62)/.10,2.))*.18;
      vec3 focus=glass[i]*(hot*4.2+wide*.60+arc)+vec3(1.,.9,.7)*pow(hot,3.)*2.2;
      c=mix(c,vec3(.03)+focus,s);}return c;}
  float marbleContact(vec3 p){float a=1.;for(int i=0;i<${MAX_MARBLES};i++){if(i>=marbleCount)break;vec4 m=marbles[i];float h=max(0.,m.y-m.w-p.y)/m.w,l=length(p.xz-m.xz)/m.w;a*=1.-.72*exp(-l*l*3.2)*exp(-h*2.5);}return a;}
`;
/** Área cercada pelo meio-fio e a sombra que ele faz no chão. */
const CURB_LIGHT = /* glsl */`
  float room(vec2 p){vec2 q=abs(p-vec2(${ARENA.x}.,${ARENA.z}.))-vec2(${ARENA.halfX - ARENA.corner}.,${ARENA.halfZ - ARENA.corner}.);return ${ARENA.corner}.-length(max(q,0.))-min(max(q.x,q.y),0.);}
  float curbSun(vec3 p){float here=room(p.xz);if(here<0.)return 1.;return smoothstep(-.7,.5,room(p.xz+sunDir.xz/sunDir.y*${CURB.height}.));}
  float curbContact(vec3 p){float d=room(p.xz);return 1.-.55*exp(-max(d,0.)*.55)*step(0.,d);}
`;
/** Coordenadas da malha: a mesma grade do colisor dentro da área e poucas divisões fora dela. */
function lines(center: number, half: number, far: number[]) {
  const w = Math.ceil((half * 2 + 20) / CELL) * CELL, list = Array.from({ length: w / CELL + 1 }, (_, i) => center - w / 2 + i * CELL);
  return [...far.map(v => center - w / 2 - v).reverse(), ...list, ...far.map(v => center + w / 2 + v)];
}
function relief() {
  const far = [60, 240, 900, 3600, 16000], xs = lines(ARENA.x, ARENA.halfX, far), zs = lines(ARENA.z, ARENA.halfZ, far), pos: number[] = [], normal: number[] = [], index: number[] = [];
  for (const z of zs) for (const x of xs) { const s = slope(x, z), l = Math.hypot(s.x, 1, s.z); pos.push(x, height(x, z), z); normal.push(-s.x / l, 1 / l, -s.z / l); }
  const w = xs.length; for (let j = 0; j + 1 < zs.length; j++) for (let i = 0; i + 1 < w; i++) { const a = j * w + i; index.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); g.setIndex(index); return g;
}
export function createGround(b: Baked) {
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9, metalness: 0 });
  patch(material, {
    key: 'ground',
    uniforms: { tColor: { value: b.groundColor }, tNormal: { value: b.groundNormal }, ring: { value: new THREE.Vector3(RING.x, RING.z, RING.radius) } },
    head: `uniform sampler2D tColor;uniform sampler2D tNormal;uniform vec3 ring;${MARBLES}${CURB_LIGHT}
      vec2 gGrad;float gHigh;float gChalk;`,
    color: /* glsl */`
      vec2 g=vPos.xz,u1=g/${TILE}.,u2=mat2(.80,.60,-.60,.80)*g/${(TILE * 3.37).toFixed(1)}+.37;
      float far=smoothstep(45.,260.,length(vViewPosition));
      vec4 c1=texture2D(tColor,u1),c2=texture2D(tColor,u2);vec3 n1=texture2D(tNormal,u1).xyz,n2=texture2D(tNormal,u2).xyz;
      vec3 dirt=c1.rgb*c1.rgb,dirt2=c2.rgb*c2.rgb;gGrad=(n1.xy-.5)*mix(1.,.55,far)+(mat2(.80,-.60,.60,.80)*(n2.xy-.5))*mix(.8,1.1,far);gHigh=mix(n1.z,n2.z,.45);
      dirt=mix(dirt,dirt2*1.05,.36+.25*far);
      float macro=texture2D(tNoise,g/310.+.2).r,macro2=texture2D(tNoise,g/120.).a;
      dirt*=.90*mix(.74,1.24,macro)*mix(.93,1.07,macro2);dirt=mix(dirt,dirt*vec3(1.12,.98,.86),macro2);
      // círculo riscado com giz
      vec2 rd=g-ring.xy;float wob=(texture2D(tNoise,g/64.).r-.5)*2.2+(texture2D(tNoise,g/17.).b-.5)*.9;
      vec2 mark=abs(g-vec2(${LINE.x.toFixed(1)},${(LINE.z - 4).toFixed(1)}));float e=min(abs(length(rd)-ring.z+wob*.62),length(vec2(max(0.,mark.x-46.),mark.y+wob*.3))),w=.40+.62*texture2D(tNoise,g/47.+.6).r;
      float dust=texture2D(tNoise,g/9.7).b*.75+texture2D(tNoise,g/3.1).b*.35+c1.a*.30-.10;
      gChalk=smoothstep(w*1.35,w*.35,e)*smoothstep(.42,.62,dust)*(.62+.6*texture2D(tNoise,g/23.).r)+.42*exp(-pow(e/(w*2.3),2.))*smoothstep(.60,.80,dust);
      gChalk=clamp(gChalk,0.,1.)*.92;
      dirt=mix(dirt,vec3(.86,.77,.67),gChalk);
      // baixadas mais escuras e úmidas, lombadas mais claras e secas
      dirt*=mix(.62,1.24,smoothstep(-1.5,1.5,vPos.y));
      diffuseColor.rgb=dirt;`,
    rough: 'roughnessFactor=mix(.93,.66,smoothstep(.45,.9,gHigh));',
    normal: 'normal=normalize((viewMatrix*vec4(normalize(vec3(-gGrad.x*1.95+vRestN.x/vRestN.y*2.1,1.,-gGrad.y*1.95+vRestN.z/vRestN.y*2.1)),0.)).xyz);',
    sun: 'dappleAt(vPos)*marbleSun(vPos)*curbSun(vPos)',
    output: 'outgoingLight*=marbleContact(vPos)*curbContact(vPos);',
  });
  const mesh = new THREE.Mesh(relief(), material); mesh.receiveShadow = true; mesh.frustumCulled = false;
  mesh.renderOrder = 1; // depois da mão e do cenário: só paga pelos pixels que aparecem
  return mesh;
}
