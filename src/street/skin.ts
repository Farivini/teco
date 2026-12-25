import * as THREE from 'three';
import { patch } from './light.ts';
import { on } from './fx-keys.ts';

/**
 * Pele: sol com passagem luz/sombra avermelhada, dois brilhos quebrados pelos poros, cor por zonas do corpo e terra grudada.
 * `detail` (opcional, por vértice): x = junta, y = polpa do dedo, z = palma, w = fino o bastante para a luz atravessar.
 */
export type SkinUniforms = { fillDir: THREE.IUniform<THREE.Vector3>; armAxis: THREE.IUniform<THREE.Vector3>; wristAt: THREE.IUniform<number>; fillPower: THREE.IUniform<number> };

/** Sem o atributo na malha, o WebGL entregaria (0, 0, 0, 1): aqui ele vale zero. */
const absent = <T extends THREE.Material>(m: T) => Object.assign(m, { defaultAttributeValues: { detail: [0, 0, 0, 0] } }) as T;

/** Filtro de brilho para pele e unha: a variação da normal dentro do pixel vira aspereza (Tokuyoshi e Kaplanyan 2021, listagem isotrópica). */
const FILTER = /* glsl */`float spread(vec3 n){vec3 u=dFdx(n),v=dFdy(n);return min(.3183*(dot(u,u)+dot(v,v)),.18);}\n`;

/** Troca o brilho direto do Three.js. Com a difusa enrolada, o brilho precisa do n·l verdadeiro: sem ele, V_GGX divide por quase zero no contorno. */
const direct = (body: string) => (chunk: string) => {
  const from = chunk.indexOf('float dotNL = saturate( dot( geometryNormal, directLight.direction ) );', chunk.indexOf('void RE_Direct_Physical')), to = chunk.indexOf('void RE_IndirectDiffuse_Physical');
  return chunk.slice(0, from) + body + '}\n' + chunk.slice(to);
};

export function skinMaterial(uniforms: SkinUniforms) {
  const material = absent(new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .5, metalness: 0, specularIntensity: 1, ior: 1.42 }));
  patch(material, {
    key: 'skin', uniforms, sun: (on('sol') ? 'vec3(.74,.80,.74)*' : '') + 'gDapple*mix(.60,1.,smoothstep(-2.6,2.2,vRest.x+.10*vRest.y))',
    varyingHead: 'attribute float skinAO;attribute float groove;attribute vec3 tint;attribute vec4 detail;varying float vAO;varying float vGroove;varying vec3 vTint;varying vec4 vDetail;\n',
    vertex: 'vAO=skinAO;vGroove=groove;vTint=tint;vDetail=detail;',
    head: FILTER + /* glsl */`varying float vAO;varying float vGroove;varying vec3 vTint;varying vec4 vDetail;
      uniform sampler2D tSkin;uniform sampler2D tWrinkle;uniform vec3 fillDir;uniform vec3 armAxis;uniform float wristAt;uniform float fillPower;uniform mat3 normalMatrix;
      float gFine;float gPore;float gDapple;float gGloss;float gKernel;float gGrit;float gSweat;vec3 gGrad;vec3 gSoft;
    `,
    color: /* glsl */`
      { // além das manchas do chão, a copa risca a mão com clarões miúdos
        vec2 q=mat2(.94,.34,-.34,.94)*(vPos.xz-sunDir.xz*(vPos.y/sunDir.y));gDapple=dappleAt(vPos)*mix(.50,1.12,smoothstep(.12,.62,texture2D(tDapple,q/vec2(74.,46.)+.31,2.4).r));}
      vec3 w=vRestN*vRestN;w*=w;w/=w.x+w.y+w.z;
      { // trama da pele presa ao repouso, projetada pelos três eixos
        const float s=1./3.1;vec4 a=texture2D(tSkin,vRest.zy*s),b=texture2D(tSkin,vRest.xz*s),c=texture2D(tSkin,vRest.xy*s);
        gFine=a.b*w.x+b.b*w.y+c.b*w.z;gPore=a.a*w.x+b.a*w.y+c.a*w.z;
        vec2 ga=a.rg-.5,gb=b.rg-.5,gc=c.rg-.5;gGrad=vec3(gb.x*w.y+gc.x*w.z,ga.y*w.x+gc.y*w.z,ga.x*w.x+gb.y*w.y);
      }
      float arm=smoothstep(-19.,-11.,vRest.z);
      vec4 wide=texture2D(tNoise,vRest.xy*.075+vRest.z*vec2(.035,.055)),near=texture2D(tNoise,vRest.zy*.17+vRest.x*vec2(.06,.10));
      // melanina e sangue variam em manchas próprias
      vec3 skin=mix(vec3(.340,.150,.090),vec3(.430,.212,.132),smoothstep(.28,.72,wide.r*.65+near.b*.35));
      skin*=mix(vec3(1.03,1.04,1.02),vec3(1.02,.88,.87),smoothstep(.3,.75,near.r));
      skin*=vTint;
      skin*=mix(vec3(1.),vec3(1.05,.84,.78),vDetail.x*.7)*mix(vec3(1.),vec3(1.06,.90,.91),vDetail.y)*mix(vec3(1.),vec3(1.10,1.13,1.13),vDetail.z);
      // terra: véu nas partes baixas e nas dobras, grãos em grupos
      float grain=texture2D(tNoise,vRest.zy*.30).b*w.x+texture2D(tNoise,vRest.xz*.30).b*w.y+texture2D(tNoise,vRest.xy*.30).b*w.z;
      gGrit=smoothstep(.63,.76,grain)*smoothstep(.62,.78,wide.r+.25*near.b-.12)*(1.-.75*arm);
      float veil=smoothstep(2.8,.0,vRest.y)*.40+smoothstep(.55,.8,near.b)*.10;
      skin=mix(skin,vec3(.270,.140,.082),veil*(1.2-gFine));
      skin*=1.-.55*gGrit;
      // linhas finas atravessadas, mais fortes na dobra do punho, onde a pele olha para cima
      vec3 side=normalize(cross(armAxis,vec3(-.2,.75,.62)));float along=dot(vRest,armAxis),across=dot(vRest,side);
      float fold=smoothstep(6.,.5,abs(along-wristAt+.4)),wr=(.24+.24*fold)*smoothstep(.15,.7,dot(vRestN,vec3(-.2,.75,.62)))*(.35+1.1*near.a);
      vec4 wk=texture2D(tWrinkle,vec2(along,across)/3.6);
      float t=along*2.6+across*.30+wide.r*.9,line=(1.-smoothstep(.03,.05+fwidth(t),abs(fract(t)-.5)))*smoothstep(.42,.62,wide.b*.6+near.r*.4)*(.26+.60*fold);
      skin*=1.-vec3(.15,.21,.23)*line;
      // suor: dedos e base do polegar brilham, o antebraço quase não
      gSweat=mix(1.,.30,smoothstep(-17.5,-13.,vRest.z))*(.42+.60*near.a)*(1.-.35*vDetail.z);
      skin*=mix(.74,1.17,gFine)*(1.-.16*gPore);
      skin*=mix(vec3(1.),vec3(.50,.30,.25),vGroove);
      diffuseColor.rgb=skin;`,
    rough: 'roughnessFactor=clamp(.50+.14*(1.-gFine)+.12*vGroove+.25*gGrit+.10*(near.r-.5),.36,.85);',
    normal: /* glsl */`{
        vec3 g=gGrad*3.1+(armAxis*(wk.r-.5)+side*(wk.g-.5))*wr*1.9;vec3 vg=normalMatrix*g;gSoft=normal;normal=normalize(normal-(vg-normal*dot(vg,normal))*.55);
        gKernel=spread(normal);gGloss=(1.-.75*gPore)*smoothstep(.15,.65,gFine)*(1.-.8*vGroove)*(1.-gGrit);}`,
    physical: direct(/* glsl */`
      // vermelho espalha mais: enxerga a normal mais lisa e passa mais do terminador (Penner 2011; GPU Gems, cap. 16)
      vec3 wrapK=vec3(.34,.11,.05);float soft=dot(gSoft,directLight.direction),fine=dot(geometryNormal,directLight.direction);
      vec3 lit=saturate((mix(vec3(fine),vec3(soft),vec3(.75,.40,.25))+wrapK)/(1.+wrapK));
      reflectedLight.directDiffuse+=lit*sqrt(lit*.6+.4)*directLight.color*BRDF_Lambert(material.diffuseContribution);
      // dois lóbulos: pele fosca e a película de suor
      float nl=saturate(fine),nv=saturate(dot(geometryNormal,geometryViewDir))+.05;vec3 h=normalize(directLight.direction+geometryViewDir);float nh=saturate(dot(geometryNormal,h)),vh=saturate(dot(geometryViewDir,h));
      float r=material.roughness*material.roughness,a=sqrt(min(1.,r*r+gKernel)),b=sqrt(min(1.,r*r*.12+.4*gKernel));
      float d=mix(D_GGX(a,nh),D_GGX(b,nh),.42*gSweat)*V_GGX_SmithCorrelated(a,nl,nv);
      reflectedLight.directSpecular+=(1.1+2.1*gSweat)*nl*d*gGloss*gGloss*directLight.color*vec3(1.,1.,1.12)*F_Schlick(material.specularColor,material.specularF90,vh);`),
    output: /* glsl */`{
        vec3 V=normalize(vViewPosition),nW=inverseTransformDirection(normal,viewMatrix);float nv=saturate(dot(normal,V));
        // a oclusão avermelha: a luz que sobra nas frestas já bateu em pele
        vec3 hole=pow(vec3(vAO),vec3(1.,1.28,1.42));float open=smoothstep(.0,.55,vAO);
        vec3 fill=vec3(1.75,1.12,.88)*pow(saturate((dot(normal,fillDir)+.35)/1.35),1.4)*fillPower;
        // terra ensolarada devolve luz quente por baixo, mais forte perto do chão
        fill+=vec3(.62,.30,.16)*(.5-.5*nW.y)*(.25+.75*exp(-max(vPos.y,0.)*.06))*.55;
        // dedos e bordas finas acendem contra o sol
        vec3 L=directionalLights[0].direction;float back=pow(saturate(dot(V,-normalize(L+gSoft*.45))),3.)+.35*saturate(-dot(gSoft,L));
        fill+=vec3(1.,.20,.055)*back*vDetail.w*gDapple*.55;
        outgoingLight=reflectedLight.directDiffuse*mix(hole,vec3(1.),open)+reflectedLight.directSpecular*open
          +(reflectedLight.indirectDiffuse*vec3(1.10,.95,.93)+diffuseColor.rgb*fill)*hole+reflectedLight.indirectSpecular*vec3(1.08,.96,.98)*(.4+1.1*gGloss)*hole.g;
      }`,
  });
  const compile = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    // a borda da sombra também avermelha
    shader.fragmentShader = shader.fragmentShader.replace(/(directLight\.color \*= )(\( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap[^;]*);/, 'float lee=$2;$1vec3(lee)+vec3(.26,.03,.0)*lee*(1.-lee);');
  };
  return material;
}

export function nailMaterial(uniforms: SkinUniforms) {
  return patch(new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .30, specularIntensity: 1, ior: 1.5, side: THREE.DoubleSide }), {
    key: 'nail', uniforms, varyingHead: 'attribute vec2 nailUV;varying vec2 vN;\n', vertex: 'vN=nailUV;',
    head: 'varying vec2 vN;uniform vec3 fillDir;uniform float fillPower;\n',
    color: /* glsl */`{
      float e=max(abs(vN.x),abs(vN.y)),ridge=texture2D(tNoise,vec2(vN.y*.11,vN.x*.01)).b,x=vN.x+.05*vN.y*vN.y;
      vec3 bed=mix(vec3(.41,.140,.108),vec3(.52,.205,.155),smoothstep(-.8,.6,vN.x)*.6+ridge*.4);
      float moon=1.-smoothstep(.22,.42,length(vec2((vN.x+1.02)*.8,vN.y*.75)));bed=mix(bed,vec3(.50,.27,.215),moon*.6);
      float tip=smoothstep(.80,.86,x);bed=mix(bed,vec3(.66,.47,.35),tip*.9);bed*=1.-.45*smoothstep(.07,.0,abs(x-.80));
      bed*=mix(vec3(1.),vec3(.40,.23,.18),smoothstep(.84,1.,e)*(1.-.75*tip));bed*=1.-.5*smoothstep(.95,1.,x);diffuseColor.rgb=bed;}`,
    normal: '{float r=texture2D(tNoise,vec2(vN.y*.12,vN.x*.01)).b;normal=bumpBy(normal,-vViewPosition,r*.0014);}',
    output: /* glsl */`{vec3 V=normalize(vViewPosition);float nf=dot(normal,fillDir);
      outgoingLight+=diffuseColor.rgb*vec3(2.6,1.45,1.05)*(.35+.65*saturate(nf))*fillPower;
      float gs=saturate(dot(normal,normalize(vec3(-.12,.55,.80))));outgoingLight+=vec3(1.,.90,.82)*pow(gs,160.)*.08;
      // reflexo comprido do céu, ao longo da unha
      float band=(vN.y+.30)*5.5;outgoingLight+=vec3(1.,.90,.82)*exp(-band*band)*smoothstep(-.75,-.2,vN.x)*smoothstep(.78,.5,vN.x)*.10*dappleAt(vPos);}`,
  });
}
