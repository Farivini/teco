import * as THREE from 'three';
import type { Baked } from './bake.ts';
import { on } from './fx-keys.ts';

/** Fim de tarde: sol baixo, à esquerda e um pouco à frente do jogador. */
export const SUN = new THREE.Vector3(-.66, .66, -.36).normalize();
export const MAX_MARBLES = 20;
export const shared = {
  tNoise: { value: null as THREE.Texture | null }, tSkin: { value: null as THREE.Texture | null }, tDapple: { value: null as THREE.Texture | null }, tWrinkle: { value: null as THREE.Texture | null }, tGround: { value: null as THREE.Texture | null }, tCaustic: { value: null as THREE.Texture | null },
  sunDir: { value: SUN },
  /** Relógio do ar, em segundos: leva a poeira dos fachos. Só anda quando a cena é desenhada. */
  air: { value: 0 },
  marbles: { value: Array.from({ length: MAX_MARBLES }, () => new THREE.Vector4(0, -100, 0, 1)) },
  /** Quantas posições acima estão em uso. */
  marbleCount: { value: 0 },
  glass: { value: Array.from({ length: MAX_MARBLES }, () => new THREE.Color(1, 1, 1)) },
};
export function useBaked(b: Baked) { shared.tNoise.value = b.noise; shared.tSkin.value = b.skin; shared.tDapple.value = b.dapple; shared.tWrinkle.value = b.wrinkle; shared.tGround.value = b.ground; }

export const DAPPLE = /* glsl */`
  uniform sampler2D tDapple;uniform vec3 sunDir;
  /** Fração de sol que atravessa a copa até o ponto p (cm). */
  float dappleAt(vec3 p){vec2 q=p.xz-sunDir.xz*(p.y/sunDir.y),d=normalize(sunDir.xz);q=vec2(dot(q,d),dot(q,vec2(-d.y,d.x)));
    float a=texture2D(tDapple,q/vec2(290.,265.)+vec2(.13,.41)).r,b=texture2D(tDapple,q/vec2(830.,710.)+vec2(.57,.22)).g;
    ${on('sol') ? 'float s=smoothstep(.12,.86,a*(.62+.55*b));return mix(.40,2.7,s*(.62+.38*s));' : 'return mix(.42,2.15,smoothstep(.12,.90,a*(.62+.55*b)));'}}
`;
type Patch = { head?: string; varyingHead?: string; vertex?: string; color?: string; rough?: string; normal?: string; sun?: string; physical?: (chunk: string) => string; output?: string; uniforms?: Record<string, THREE.IUniform>; key: string };
/** Acrescenta GLSL procedural a um material padrão, mantendo sombras, ambiente e tone mapping do Three.js. */
export function patch<T extends THREE.Material>(material: T, p: Patch): T {
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, shared, p.uniforms ?? {});
    shader.vertexShader = '#ifdef JOINED\nattribute vec3 rest;\n#endif\nvarying vec3 vRest;varying vec3 vPos;varying vec3 vRestN;\n' + (p.varyingHead ?? '') + shader.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vRest=position;vRestN=normal;\n#ifdef JOINED\nvRest=rest;\n#endif\n${p.vertex ?? ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        {vec4 wp=vec4(transformed,1.);
        #ifdef USE_INSTANCING
        wp=instanceMatrix*wp;
        #endif
        vPos=(modelMatrix*wp).xyz;}`);
    let f = shader.fragmentShader;
    f = f.replace('#include <color_fragment>', `#include <color_fragment>\n${p.color ?? ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${p.rough ?? ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${p.normal ?? ''}`)
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight );\n directLight.color*=${p.sun ?? 'dappleAt(vPos)'};`));
    if (p.physical) f = f.replace('#include <lights_physical_pars_fragment>', p.physical(THREE.ShaderChunk.lights_physical_pars_fragment));
    if (on('nevoa')) f = f.replace('#include <fog_fragment>', HAZE);
    if (p.output) f = f.replace('#include <opaque_fragment>', `${p.output}\n#include <opaque_fragment>`);
    shader.fragmentShader = 'varying vec3 vRest;varying vec3 vPos;varying vec3 vRestN;uniform sampler2D tNoise;\n' + DAPPLE + BUMP + (p.head ?? '') + '\n' + f;
  };
  material.customProgramCacheKey = () => 'teco-' + p.key;
  return material;
}
/** Ar com poeira: mais denso rente ao chão e dourado para o lado do sol. Entra no lugar da neblina lisa, sem passada extra. */
const HAZE = /* glsl */`{vec3 ray=vPos-cameraPosition;float d=length(ray);if(d>170.){float k=max(0.,dot(ray/d,normalize(vec3(sunDir.x,.22,sunDir.z))));
    float f=(1.-exp(-(d-170.)*.00017))*exp(-max(0.,vPos.y)*.0022);gl_FragColor.rgb=mix(gl_FragColor.rgb,mix(vec3(.80,.64,.49),vec3(1.,.83,.56),k*k),f*(.55+.45*k*k));}}`;
const BUMP = /* glsl */`
  vec3 bumpBy(vec3 n,vec3 viewPos,float h){vec3 sx=dFdx(viewPos),sy=dFdy(viewPos),a=cross(sy,n),b=cross(n,sx);float d=dot(sx,a);return normalize(max(abs(d),1e-9)*n-sign(d)*(dFdx(h)*a+dFdy(h)*b));}
`;

/** Céu de fim de tarde para reflexos e luz ambiente (convertido em PMREM). */
export const SKY = /* glsl */`
  vec3 skyLight(vec3 d,vec3 s){float y=d.y,k=max(0.,dot(d,s));
    vec3 c=mix(vec3(1.05,.80,.55),vec3(.34,.52,.86),smoothstep(-.02,.62,y));
    c+=vec3(1.9,1.05,.42)*pow(k,5.)*.55+vec3(5.,3.3,1.7)*pow(k,60.);
    return c;}
`;
export function environment(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(50, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { s: { value: SUN } }, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 d;uniform vec3 s;${SKY}
    void main(){vec3 n=normalize(d);vec3 c=skyLight(n,s);
      vec3 ground=vec3(.42,.20,.105);c=mix(c,ground,smoothstep(.03,-.05,n.y));
      // copa da mangueira à frente e muros laterais
      float leaf=smoothstep(.25,.5,n.y)*smoothstep(.35,-.55,n.z)*smoothstep(-.75,-.2,n.x);c=mix(c,vec3(.12,.15,.035),leaf*.75);
      float wall=smoothstep(.02,.06,n.y)*(1.-smoothstep(.20,.27,n.y))*smoothstep(.3,.6,n.x);c=mix(c,vec3(.50,.30,.18),wall);
      gl_FragColor=vec4(c,1.);}` }));
  scene.add(dome);
  const pmrem = new THREE.PMREMGenerator(renderer), target = pmrem.fromScene(scene, .015);
  pmrem.dispose(); dome.geometry.dispose(); (dome.material as THREE.Material).dispose();
  return target.texture;
}
