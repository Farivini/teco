import * as THREE from 'three';
import type { Baked } from './bake.ts';
import { MAX_MARBLES, patch } from './light.ts';

export const RING = { x: -1.2, z: -86, radius: 45 };
const TILE = 47;

/** Sombra, luz focada pelo vidro e contato das burquinhas, calculados analiticamente no chão. */
const MARBLES = /* glsl */`
  uniform vec4 marbles[${MAX_MARBLES}];uniform vec3 glass[${MAX_MARBLES}];
  vec3 marbleSun(vec3 p){vec3 c=vec3(1.);for(int i=0;i<${MAX_MARBLES};i++){vec4 m=marbles[i];vec3 d=m.xyz-p;float t=dot(d,sunDir);if(t<-m.w||dot(d,d)>m.w*m.w*30.)continue;
      vec3 off=d-sunDir*t;float l=length(off)/m.w,soft=.10+.045*max(0.,t)/m.w;float s=1.-smoothstep(1.-soft,1.+soft,l);
      // foco: mancha brilhante e colorida dentro da sombra
      vec2 q=(p.xz-m.xz)/m.w+sunDir.xz/length(sunDir.xz)*.95;float along=dot(q,sunDir.xz/length(sunDir.xz)),across=dot(q,vec2(-sunDir.z,sunDir.x)/length(sunDir.xz));
      float hot=exp(-(along*along*7.+across*across*16.)),wide=exp(-(along*along*2.2+across*across*4.5));
      float arc=exp(-pow((l-.62)/.10,2.))*.18;
      vec3 focus=glass[i]*(hot*4.2+wide*.60+arc)+vec3(1.,.9,.7)*pow(hot,3.)*2.2;
      c=mix(c,vec3(.03)+focus,s);}return c;}
  float marbleContact(vec3 p){float a=1.;for(int i=0;i<${MAX_MARBLES};i++){vec4 m=marbles[i];float h=max(0.,m.y-m.w-p.y)/m.w,l=length(p.xz-m.xz)/m.w;a*=1.-.72*exp(-l*l*3.2)*exp(-h*2.5);}return a;}
`;
export function createGround(b: Baked) {
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9, metalness: 0 });
  patch(material, {
    key: 'ground',
    uniforms: { tColor: { value: b.groundColor }, tNormal: { value: b.groundNormal }, ring: { value: new THREE.Vector3(RING.x, RING.z, RING.radius) } },
    head: `uniform sampler2D tColor;uniform sampler2D tNormal;uniform vec3 ring;${MARBLES}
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
      float e=length(rd)-ring.z+wob*.62,w=.40+.62*texture2D(tNoise,g/47.+.6).r;
      float dust=texture2D(tNoise,g/9.7).b*.75+texture2D(tNoise,g/3.1).b*.35+c1.a*.30-.10;
      gChalk=smoothstep(w*1.35,w*.35,abs(e))*smoothstep(.42,.62,dust)*(.62+.6*texture2D(tNoise,g/23.).r)+.42*exp(-pow(e/(w*2.3),2.))*smoothstep(.60,.80,dust);
      gChalk=clamp(gChalk,0.,1.)*.92;
      dirt=mix(dirt,vec3(.86,.77,.67),gChalk);
      diffuseColor.rgb=dirt;`,
    rough: 'roughnessFactor=mix(.93,.66,smoothstep(.45,.9,gHigh));',
    normal: 'normal=normalize((viewMatrix*vec4(normalize(vec3(-gGrad.x*1.55,1.,-gGrad.y*1.55)),0.)).xyz);',
    sun: 'dappleAt(vPos)*marbleSun(vPos)',
    output: 'outgoingLight*=marbleContact(vPos);',
  });
  const geometry = new THREE.PlaneGeometry(1, 1); geometry.rotateX(-Math.PI / 2); geometry.scale(5200, 1, 5200);
  const mesh = new THREE.Mesh(geometry, material); mesh.receiveShadow = true; mesh.position.z = -1200;
  return mesh;
}
