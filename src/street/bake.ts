import * as THREE from 'three';
import { SUN } from './light.ts';

/** Texturas geradas por código na GPU, uma única vez, no carregamento. Nenhum arquivo de imagem é usado. */
export const NOISE = /* glsl */`
  float h1(vec2 p){p=fract(p*vec2(.1031,.1030)+.5);p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13);}
  float h12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
  vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
  float vnoise(vec2 p,float per){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
    float a=h12(mod(i,per)),b=h12(mod(i+vec2(1,0),per)),c=h12(mod(i+vec2(0,1),per)),d=h12(mod(i+vec2(1,1),per));return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);}
  float fbm(vec2 p,float per){float s=0.,a=.5,t=0.;for(int i=0;i<5;i++){s+=a*vnoise(p,per);t+=a;p=p*2.+vec2(per,0.);per*=2.;a*=.52;}return s/t;}
  // x: F1, y: F2-F1, z: id
  vec3 cells(vec2 p,float per){vec2 i=floor(p),f=fract(p);float d1=9.,d2=9.,id=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),c=mod(i+g,per);vec2 o=h22(c);float d=length(g+o-f);if(d<d1){d2=d1;d1=d;id=h12(c+17.);}else if(d<d2)d2=d;}return vec3(d1,d2-d1,id);}
`;
function bake(renderer: THREE.WebGLRenderer, size: number, body: string, from?: THREE.Texture) {
  const target = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
  target.texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const material = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { tFrom: { value: from ?? null } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `precision highp float;varying vec2 u;uniform highp sampler2D tFrom;${NOISE}${body}` });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material), camera = new THREE.Camera(); quad.frustumCulled = false;
  const before = renderer.getRenderTarget(); renderer.setRenderTarget(target); renderer.render(quad, camera); renderer.setRenderTarget(before);
  quad.geometry.dispose(); material.dispose();
  return target.texture;
}

/** Lado (cm) do ladrilho de terra. */
export const GROUND_TILE = 47;
/** Direção horizontal do sol no ladrilho e quanto ele sobe por cm andado: o sol não se mexe, então a sombra de cada grão vem pronta. */
const flat = Math.hypot(SUN.x, SUN.z), SUN_FLAT = { x: SUN.x / flat, y: SUN.z / flat, z: SUN.y / flat };
export type Baked = ReturnType<typeof bakeAll>;
export function bakeAll(renderer: THREE.WebGLRenderer, groundSize: number) {
  /** Ruído de uso geral: fbm largo, bordas celulares, fbm fino, manchas. */
  const noise = bake(renderer, 512, `void main(){gl_FragColor=vec4(fbm(u*8.,8.),cells(u*18.+.35*fbm(u*12.,12.),18.).y,fbm(u*48.,48.),smoothstep(.3,.7,fbm(u*5.+3.,5.)));}`);
  /** Trama da pele: sulcos poligonais, poros e rugosidade. rg = gradiente, b = altura, a = poros. */
  const skin = bake(renderer, 512, `
    float H(vec2 p){vec2 w=p+.012*vec2(fbm(p*10.,10.),fbm(p*10.+4.,10.));vec3 c=cells(p*vec2(15.,15.),15.);
      vec3 a2=cells(w*30.,30.);float lines=smoothstep(0.,.22,a2.y);float broad=smoothstep(0.,.16,c.y);float pore=1.-smoothstep(.0,.16,cells(p*22.+7.,22.).x);
      return lines*.22+broad*.04+fbm(p*60.,60.)*.50+fbm(p*120.,120.)*.22+fbm(p*14.,14.)*.40-pore*.42;}
    void main(){float e=1./512.;float h=H(u);float pore=1.-smoothstep(.02,.2,cells(u*22.+7.,22.).x);gl_FragColor=vec4(.5+.5*(H(u+vec2(e,0.))-h)*1.6,.5+.5*(H(u+vec2(0.,e))-h)*1.6,h*.5+.3,pore);}`);
  /** Pregas finas e paralelas do punho. rg = gradiente, b = altura. */
  const wrinkle = bake(renderer, 512, `
    float H(vec2 p){vec2 w=p+vec2(.030*(fbm(p*vec2(6.,6.),6.)-.5)+.012*(fbm(p*22.,22.)-.5),0.);
      float a=vnoise(vec2(w.x*44.,p.y*5.),44.),b=vnoise(vec2(w.x*88.+3.,p.y*11.),88.),c=vnoise(vec2(p.x*36.+p.y*36.,p.y*36.-p.x*12.),36.);
      return pow(1.-abs(a*2.-1.),2.2)*-.60*smoothstep(.3,.7,fbm(p*7.,7.))-pow(1.-abs(b*2.-1.),3.)*.42+c*.12;}
    void main(){float e=1./512.,h=H(u);gl_FragColor=vec4(.5+.5*(H(u+vec2(e,0.))-h)*2.2,.5+.5*(H(u+vec2(0.,e))-h)*2.2,h+.9,1.);}`);
  /**
   * Terra batida em dois passos. Primeiro o relevo do grão: pó, areia grossa e pedrisco são pedrinhas inteiras, cada uma com
   * forma e tom próprios, assentadas umas sobre as outras. rg = altura em 16 bits, b = tom.
   */
  const grit = bake(renderer, groundSize, `
    float top,tone;
    /** Uma camada de grãos com até um por célula. keep: quantos existem; rise: altura (cm) de um grão cheio. */
    void grains(vec2 p,float n,float keep,float rise,float sink,float seed){p*=n;vec2 i=floor(p),f=fract(p);
      for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),c=mod(i+g,n)+seed;float k=h12(c+9.);if(k>keep)continue;
        vec2 o=h22(c);float q=h12(c+31.),a=q*6.283,size=.30+.34*fract(k*57.3);vec2 d=g+.15+.7*o-f;d=vec2(d.x*cos(a)+d.y*sin(a),d.y*cos(a)-d.x*sin(a))*vec2(1.,1.15+.75*o.x)/size;
        // entre redondo e quebrado: grão de areia tem quina
        float l=mix(length(d),max(abs(d.x)+.25*abs(d.y),abs(d.y)*.95+.3*abs(d.x)),.55);if(l>=1.)continue;
        float h=(1.-l*l*l)*rise*size*2.2-sink+rise*.22*dot(d,o-.5);if(h>top){top=h;tone=mix(tone,.13+.30*o.y+.34*step(.90,o.x)*o.y+.40*step(.97,q),smoothstep(0.,.22,1.-l));}}}
    void main(){float wide=fbm(u*5.,5.),loose=smoothstep(.36,.62,fbm(u*7.+3.,7.)),dust=fbm(u*96.,96.),fine=h12(floor(u*${groundSize}.));
      top=wide*.30+dust*.050;tone=.30+.26*(dust-.5)+.10*(fine-.5);float bed=top;top=0.;vec2 w=u+.0045*vec2(vnoise(u*38.,38.)-.5,vnoise(u*38.+17.,38.)-.5);
      grains(w,310.,.80,.048,.0,0.);grains(w,190.,.22+.45*loose,.085,.014,40.);grains(u,108.,.02+.13*loose,.13,.034,80.);grains(u,76.,.008+.026*loose,.125,.036,120.);
      float h=clamp((bed+top)/.9,0.,.999)*255.;gl_FragColor=vec4(floor(h)/255.,fract(h),clamp(tone,0.,1.),1.);}`);
  /** Depois o que o chão usa: rg = inclinação do grão, b = tom já com as frestas escuras, a = quanto o sol rasante alcança (também diz onde o giz pega). */
  const texel = GROUND_TILE / groundSize, reach = Math.max(1, Math.round(groundSize / 1024));
  const ground = bake(renderer, groundSize, `
    float H(ivec2 p){vec2 t=texelFetch(tFrom,p&${groundSize - 1},0).rg;return (t.x+t.y/255.)*.9;}
    void main(){ivec2 p=ivec2(gl_FragCoord.xy);float h=H(p);
      vec2 g=vec2(H(p+ivec2(1,0))-H(p-ivec2(1,0)),H(p+ivec2(0,1))-H(p-ivec2(0,1)))/${(2 * texel).toFixed(5)};
      float round=0.;for(int k=0;k<8;k++){float a=float(k)*.7854;round+=max(-.02,H(p+ivec2(vec2(cos(a),sin(a))*${(3.4 * reach).toFixed(1)}+.5))-h);}
      float block=0.;for(int k=1;k<=7;k++){float far=float(k)*${reach.toFixed(1)};block=max(block,H(p+ivec2(vec2(${SUN_FLAT.x.toFixed(4)},${SUN_FLAT.y.toFixed(4)})*far+.5))-h-far*${(texel * SUN_FLAT.z).toFixed(5)});}
      float open=1.-smoothstep(.0,.55,round);
      gl_FragColor=vec4(.5+.5*clamp(g/1.6,-1.,1.),texelFetch(tFrom,p,0).b*mix(.46,1.,open),(1.-.92*smoothstep(.0,.055,block))*mix(.65,1.,open));}`, grit);
  /**
   * Luz filtrada pela copa. Cada fresta projeta o disco do sol: uma elipse esticada no rumo dele, sem borda, e as vizinhas somam.
   * x acompanha o sol, y cruza. r = clarões, g = onde a copa é rala.
   */
  const dapple = bake(renderer, 512, `
    float suns(vec2 p,vec2 n,float keep,float seed){p*=n;vec2 i=floor(p),f=fract(p);float s=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),c=mod(i+g,n)+seed;float k=h12(c+9.);if(k>keep)continue;
      vec2 o=h22(c+3.),d=(g+.1+.8*o-f)/(.55+.50*fract(k*37.));float q=max(0.,1.-dot(d,d));s+=q*q*(.45+.75*fract(k*91.));}return s;}
    void main(){float thin=fbm(u*4.+7.,4.),open=smoothstep(.40,.66,thin),gate=smoothstep(.43,.66,thin+.22*(fbm(u*11.,11.)-.5));vec2 w=u+.034*vec2(fbm(u*10.,10.)-.5,fbm(u*10.+5.,10.)-.5);
      float v=suns(w,vec2(13.,19.),.52,0.)*.95+suns(w+.37,vec2(22.,33.),.42,50.)*.7;gl_FragColor=vec4(1.-exp(-v*mix(.14,1.35,gate)-.14*open),open,0.,1.);}`);
  return { noise, skin, wrinkle, ground, dapple };
}
