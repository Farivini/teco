import * as THREE from 'three';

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
function bake(renderer: THREE.WebGLRenderer, size: number, body: string, srgb = false) {
  const target = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
  target.texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const material = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `precision highp float;varying vec2 u;${NOISE}${body}` });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material), camera = new THREE.Camera(); quad.frustumCulled = false;
  const before = renderer.getRenderTarget(); renderer.setRenderTarget(target); renderer.render(quad, camera); renderer.setRenderTarget(before);
  quad.geometry.dispose(); material.dispose(); void srgb;
  return target.texture;
}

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
  const dirt = `
    float stone(vec2 p,float n,float r,float keep,out float id){vec3 c=cells(p*n,n);id=c.z;float s=r*(.30+.70*fract(c.z*3.7));return sqrt(max(0.,1.-pow(c.x/s,2.)))*s*step(1.-keep,fract(c.z*7.7));}
    float ridge(vec2 p,float n){return 1.-abs(vnoise(p*n,n)*2.-1.);}
    float H(vec2 p){float a,b,c;vec2 w=p+.030*vec2(fbm(p*8.,8.)-.5,fbm(p*8.+9.,8.)-.5)+.006*vec2(fbm(p*60.,60.)-.5,fbm(p*60.+5.,60.)-.5);
      float base=fbm(p*6.,6.)*1.0+fbm(w*24.,24.)*.62+fbm(w*70.,70.)*.42+fbm(p*180.,180.)*.20;
      float clods=stone(w,40.,.55,.40,a)*.55+stone(w+.31,84.,.55,.55,b)*.42+stone(w+.77,190.,.6,.6,c)*.18;
      float patchy=smoothstep(.38,.62,fbm(p*7.+2.,7.));
      float cracks=pow(ridge(w,16.),9.)*.16*patchy;float pits=smoothstep(.60,.78,fbm(w*30.+5.,30.))*.24;
      return base+clods*mix(.35,1.,patchy)-pits-cracks;}
  `;
  const groundNormal = bake(renderer, groundSize, `${dirt}void main(){float e=1./${groundSize}.;float h=H(u);vec2 g=vec2(H(u+vec2(e,0.))-h,H(u+vec2(0.,e))-h)*${(groundSize / 1024 * 5.2).toFixed(2)};gl_FragColor=vec4(.5+.5*g,h*.42,1.);}`);
  const groundColor = bake(renderer, groundSize, `${dirt}void main(){float a,b,c;float h=H(u);vec2 w=u+.030*vec2(fbm(u*8.,8.)-.5,fbm(u*8.+9.,8.)-.5)+.006*vec2(fbm(u*60.,60.)-.5,fbm(u*60.+5.,60.)-.5);
      float tone=fbm(u*9.+1.,9.),fine=fbm(u*110.,110.),grainy=fbm(u*230.+4.,230.);
      vec3 col=mix(vec3(.180,.088,.053),vec3(.355,.200,.128),smoothstep(.28,.74,tone*.45+fine*.35+grainy*.20));
      col=mix(col,vec3(.46,.262,.165),smoothstep(.60,.82,fbm(w*34.,34.))*.45);
      float g1=stone(w,40.,.55,.40,a),g2=stone(w+.31,84.,.55,.55,b),g3=stone(w+.77,190.,.6,.6,c);
      col*=mix(1.,mix(.72,1.35,a),smoothstep(.0,.12,g1)*.6);col*=mix(1.,mix(.66,1.45,b),smoothstep(.0,.12,g2)*.6);
      col=mix(col,vec3(.52,.36,.26),smoothstep(.05,.2,g3)*step(.92,c)*.7);
      col*=mix(.40,1.22,smoothstep(.62,1.62,h));gl_FragColor=vec4(sqrt(col),smoothstep(.4,1.7,h));}`);
  /** Luz filtrada pela copa: clarões arredondados com borda macia, sobrepostos em duas escalas. */
  const dapple = bake(renderer, 512, `
    float spots(vec2 p,float n,float cut){float s=0.;vec2 i=floor(p*n),f=fract(p*n);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),c=mod(i+g,n);vec2 o=h22(c+3.);float k=h12(c+9.);if(k<cut)continue;float r=.22+.42*fract(k*9.1);vec2 d=(g+o-f)*vec2(1.,.72+.6*fract(k*5.3));s=max(s,1.-smoothstep(r*.55,r,length(d)));}return s;}
    void main(){vec2 w=u+.035*vec2(fbm(u*9.,9.)-.5,fbm(u*9.+5.,9.)-.5);float open=smoothstep(.40,.66,fbm(u*4.+7.,4.));float a=spots(w,9.,.35),b=spots(w+.37,17.,.45);
      float v=clamp(open*.85*(.35+.65*max(a,b))+.55*a*b+.35*b*open+.22*a,0.,1.);gl_FragColor=vec4(v,open,a,1.);}`);
  return { noise, skin, wrinkle, groundNormal, groundColor, dapple };
}
