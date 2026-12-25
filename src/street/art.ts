import * as THREE from 'three';
import { shared } from './light.ts';
import { createMarble, type Glass } from './marble.ts';

/**
 * A parte pintada das cartinhas: rua desfocada ao fundo, chão com giz e a bolinha 3D de cada jogadeira, e o fogo azul das supremas.
 * Usa o mesmo desenhista 3D da partida, no mesmo canvas, atrás da tela de escolha: nada é duplicado na memória e, com a tela
 * fechada, nada daqui é desenhado.
 */
/** Medidas da cartinha, em unidades próprias: o tamanho na tela é uma escala. `win`: janela por onde se vê a pintura. */
export const CARD = { w: 300, h: 446, win: { x: 14, y: 60, w: 272, h: 192 } };
/** Onde fica o meio da bolinha dentro da cartinha, e quantas unidades vale um centímetro dela. */
const SPOT = { x: 130, y: 160, half: 100 }, BIG = 1.75;
const HEAD = /* glsl */`precision highp float;varying vec2 u;uniform vec2 size;uniform vec2 from;uniform float time;uniform float seed;uniform vec3 ink;uniform sampler2D tNoise;
  float grain(vec2 p){return texture2D(tNoise,p).r;}
  /** Ruído macio para o fogo: um nível borrado da mesma textura, sem o farelo que faz a chama parecer nuvem. */
  float soft(vec2 p){return clamp((texture2D(tNoise,p,3.2).r-.32)/.36,0.,1.);}
  /** Língua de fogo: colunas que sobem e afinam. x em unidades da cartinha, y para cima, 0 na base; devolve 0 fora e 1 no miolo. */
  float tongue(float x,float y,float tall,float s,float t){
    x+=(soft(vec2(x/420.+s,y/520.-t*.30))-.5)*34.*smoothstep(0.,60.,y);
    float a=soft(vec2(x/300.+s,y/900.-t*.17)),b=soft(vec2(x/150.+s*2.3,y/430.-t*.36)),c=soft(vec2(x/74.+s*1.7,y/210.-t*.62));
    float n=a*.50+b*.34+c*.16;return clamp((n-.22-.62*y/tall)/.34,0.,1.);}
  /** Azul-escuro, azul, ciano e quase branco, do mais frio ao miolo. */
  vec3 blaze(float h){vec3 c=mix(vec3(.02,.05,.36),vec3(.03,.33,1.),smoothstep(.05,.45,h));c=mix(c,vec3(.34,.86,1.),smoothstep(.45,.78,h));return mix(c,vec3(.93,1.,1.),smoothstep(.80,1.,h));}
`;
/** Em volta da cartinha: sombra comum, ou labaredas que sobem pelas bordas. `heat` 0 é sombra. */
const HALO = /* glsl */`uniform float heat;
  float box(vec2 p){vec2 q=abs(p-vec2(150.,223.))-vec2(143.,216.);return length(max(q,0.))+min(max(q.x,q.y),0.);}
  void main(){vec2 p=from+vec2(u.x,1.-u.y)*size;
    float s=box(p-vec2(5.,12.)),shade=.62*exp(-max(s,0.)/17.);
    if(heat<=0.){gl_FragColor=vec4(0.,0.,0.,shade);return;}
    // No alto as labaredas passam de 100 acima da borda; dos lados correm rente, para cima, com uns 20 de largura.
    float mid=1.-.45*pow(abs(p.x-150.)/160.,2.),top=tongue(p.x,8.-p.y,118.*mid,seed,time)*smoothstep(-14.,8.,p.x+10.*soft(vec2(p.y/90.,time*.3)))*smoothstep(314.,292.,p.x-10.*soft(vec2(p.y/90.+.4,time*.3)))*step(p.y,40.);
    float out_=max(-p.x+4.,p.x-296.),lick=soft(vec2((p.x>150.?.5:0.)+seed+out_/260.,p.y/210.+time*.44))*.62+soft(vec2((p.x>150.?.7:.2)+seed,p.y/90.+time*.70))*.38;
    float fringe=clamp((lick*1.25-.18-out_/30.)/.95,0.,1.)*smoothstep(455.,330.,p.y)*smoothstep(-34.,20.,p.y)*step(-6.,out_);
    float under=p.y>400.?clamp((soft(vec2(p.x/210.+seed,p.y/150.+time*.35))*1.1-.10-max(box(p),0.)/26.)/1.5,0.,1.):0.;
    float d=box(p),h=max(max(top*.93,fringe*.88),under*.8),glow=exp(-max(d,0.)/34.)*.42;h*=.45+.55*heat;
    // fagulhas
    vec2 g=vec2(p.x/19.,p.y/34.+time*1.5+3.*fract(sin(floor(p.x/19.)*71.7)*43.7)),id=floor(g);float r=fract(sin(dot(id,vec2(12.98,78.23)))*43758.5);vec2 o=fract(g)-.5-.5*vec2(r-.5,fract(r*17.)-.5);
    float spark=step(.80,r)*smoothstep(.10,.02,length(o*vec2(1.,1.8)))*(1.-smoothstep(70.,150.,-p.y))*step(0.,d);
    float edge=smoothstep(0.,26.,p.x-from.x)*smoothstep(0.,26.,from.x+size.x-p.x)*smoothstep(0.,30.,p.y-from.y);
    float k=smoothstep(0.,.30,h)*edge,g2=glow*edge*heat;vec3 col=blaze(h)*k+vec3(.04,.20,.85)*g2*(1.-k*.7)+vec3(.6,.9,1.)*spark*edge*heat;
    gl_FragColor=vec4(col,max(shade*.8,k*.9));}`;
/** Janela da jogadeira: chão batido com o sol do fim da tarde, o círculo de giz e a sombra colorida da bolinha. */
const EARTH = /* glsl */`uniform float big;
  void main(){vec2 p=vec2(u.x,1.-u.y)*size,c=vec2(${SPOT.x - CARD.win.x}.,${SPOT.y - CARD.win.y + 66}.),q=p-c;
    float g=grain(p/210.+seed),f=texture2D(tNoise,p/64.+seed).b,crack=texture2D(tNoise,p/300.+seed).g;
    vec3 soil=mix(vec3(.60,.345,.195),vec3(.80,.50,.30),smoothstep(.30,.72,g*.55+f*.50));soil*=.93+.09*smoothstep(.0,.10,crack);
    // sol entrando pela esquerda e pela copa da árvore
    float sun=smoothstep(.15,.75,soft(vec2(p.x*.75+p.y*.6,p.y*1.2-p.x*.35)/420.+seed*1.7+.2));vec3 col=soil*mix(vec3(.62,.55,.62),vec3(1.24,1.07,.85),sun);
    // giz: anel torto e riscos em volta, falhando onde a terra é alta
    vec2 e=q/vec2(112.,52.);float r=length(e),t=atan(e.y,e.x),wob=.03*sin(t*3.+seed*20.)+.02*sin(t*5.),keep=smoothstep(.36,.52,f*.7+g*.35);
    float chalk=smoothstep(.052,.022,abs(r-1.-wob))*keep;
    float ray=abs(fract(t*22./6.2832+seed)-.5),far=1.28+.13*sin(floor(t*22./6.2832+seed)*2.4);chalk=max(chalk,smoothstep(.10,.04,ray)*smoothstep(1.12,1.16,r)*smoothstep(far+.10,far,r)*keep*.85);
    col=mix(col,vec3(.97,.94,.87),chalk*.86);
    // sombra para a direita, com a luz que atravessa o vidro no meio dela
    vec2 s=(q-vec2(30.*big,6.))/vec2(74.*big,20.*big);float dark=smoothstep(1.15,.25,length(s));col*=1.-.66*dark;col+=ink*ink*.95*exp(-dot(s-vec2(.20,.05),s-vec2(.20,.05))*7.);
    vec2 v=u-.5;col*=1.-1.15*dot(v,v);gl_FragColor=vec4(col,1.);}`;
/** Janela da suprema: fogo por trás e a silhueta da bolinha, com o que há dentro quase aparecendo. `motif`: 0 cobra, 1 casario, 2 raio. */
const NIGHT = /* glsl */`uniform float motif;
  float h1(float n){return fract(sin(n*91.7)*4375.5);}
  void main(){vec2 p=vec2(u.x,1.-u.y)*size,c=vec2(${SPOT.x - CARD.win.x + 8}.,${SPOT.y - CARD.win.y + 6}.),q=(p-c)/75.;float v=1.-p.y/size.y;
    float r=length(q),x=p.x+q.x*16.*exp(-abs(r-1.)*3.),n=soft(vec2(p.x/150.+seed,p.y/200.+time*.4));
    // Uma cortina funda e escura, outra na frente, mais viva, que se abre em volta da bolinha.
    float far=tongue(x*1.25+90.,size.y-p.y,210.,seed+.4,time*.8),near=tongue(x,size.y-p.y-26.*exp(-q.x*q.x*1.6),150.,seed,time);
    vec3 col=mix(vec3(.010,.018,.080),vec3(.015,.05,.24),1.-v);col=mix(col,blaze(far*.42),smoothstep(0.,.5,far)*.75);col=mix(col,blaze(near*.86),smoothstep(0.,.32,near));col+=vec3(.05,.28,.95)*exp(-abs(r-1.)*7.)*.55;
    if(r<1.02){vec3 N=vec3(q.x,-q.y,sqrt(max(0.,1.-r*r))),I=vec3(0.,0.,1.);float w=time*.42+seed*6.;
      // Olha para dentro do vidro: o desenho fica um pouco atrás da superfície.
      vec3 m=normalize(N-I*.28);m=vec3(m.x*cos(w)+m.z*sin(w),m.y,m.z*cos(w)-m.x*sin(w));float t=atan(m.z,m.x),rim=pow(1.-N.z,2.2);vec3 in_=vec3(.012,.020,.060);
      if(motif<.5){ // a cobra dá voltas da base ao topo, mais fina nas pontas, com escamas
        float y=m.y*1.55-t/6.2832,k=abs(fract(y)-.5)*2.,wide=.56*(1.-.75*abs(m.y)),body=smoothstep(wide+.08,wide-.06,1.-k);vec2 sc=vec2(t*9.,m.y*26.);float scale=.55+.45*abs(sin(sc.x+floor(sc.y)*1.57)*sin(sc.y*3.1416));
        in_+=blaze(.30+.42*k*scale)*body*(.30+.85*k)*(.75+.35*sin(t*2.+time*2.6));
        for(int i=0;i<2;i++){vec3 eye=normalize(vec3(.42+.02*float(i),.30-.02*float(i),.80));eye.x+=float(i)*.26-.13;float d=length(m-normalize(eye));in_+=vec3(.8,1.,1.)*smoothstep(.075,.035,d)*1.1;}
      }else if(motif<1.5){ // casario na sombra, janelas acesas, estrelas e lua
        float col_=t*2.7,id=floor(col_),x=fract(col_),wall=-.30+.13*h1(id),roof=wall+(.17-.05*h1(id+3.))*(1.-abs(x-.5)*2.),night=smoothstep(-.5,.9,m.y);
        in_+=mix(vec3(.07,.26,.78),vec3(.012,.03,.16),night)*.95;vec2 st=vec2(t*6.,m.y*7.);float s=h1(dot(floor(st),vec2(3.1,17.7)));in_+=vec3(.75,.9,1.)*step(.72,s)*smoothstep(.15,.03,length(fract(st)-.5))*step(roof+.08,m.y)*(.5+.5*sin(time*2.+s*60.));
        vec3 moon=normalize(vec3(-.45,.62,.55));float d=length(m-moon);in_+=vec3(.85,.95,1.)*smoothstep(.20,.17,d)*smoothstep(.13,.17,length(m-normalize(moon+vec3(.14,.06,.02))));
        if(m.y<roof){ // porta e janela de cada casa; embaixo, a rua com a luz que escapa
          in_=vec3(.006,.010,.032);float base=-.56,h=(m.y-base)/(wall-base),lit=step(.3,h1(id*7.));vec3 warm=vec3(1.,.64,.22);
          float pane=step(abs(x-.30),.10)*step(abs(h-.60),.17)*step(.012,abs(x-.30))+step(abs(x-.70),.09)*step(0.,h)*step(h,.78);in_+=warm*lit*pane*.95;
          if(m.y<base)in_=vec3(.010,.018,.055)+warm*lit*.42*exp(-(base-m.y)*7.)*(exp(-pow((x-.70)*7.,2.))+.6*exp(-pow((x-.30)*7.,2.)));}
      }else{ // nuvem carregada e o raio que desce
        float cl=grain(m.xy*.32+vec2(time*.010,seed)),x=m.x-.34*(grain(vec2(m.y*.55+seed,.3))-.5)*3.-.10*(grain(vec2(m.y*2.1,.7+seed))-.5)*4.;
        float beat=.40+.60*pow(.5+.5*sin(time*2.1+3.*sin(time*.83)),6.),front=smoothstep(-.15,.35,m.z),bolt=smoothstep(.055,.012,abs(x)),aura=exp(-abs(x)*7.);
        float side=smoothstep(.040,.008,abs(x-.55*(.10-m.y)-.10))*step(m.y,.10)*step(-.55,m.y);
        in_+=vec3(.05,.12,.34)*smoothstep(.35,.70,cl)*(.9+m.y)+((bolt+side*.7)*vec3(.80,.95,1.)*1.2+aura*vec3(.05,.26,.85))*front*(beat+.25);
      }
      in_*=.55+.45*N.z;in_+=blaze(.42+.4*n)*rim*1.25+vec3(.85,.97,1.)*smoothstep(.965,.985,dot(N,normalize(vec3(-.45,.62,.66))))*.75;
      col=mix(col,in_,smoothstep(1.015,.985,r));}
    vec2 w2=u-.5;col*=1.-.7*dot(w2,w2);gl_FragColor=vec4(col,1.);}`;
const BACK = /* glsl */`uniform sampler2D tBack;uniform float cold;
  void main(){vec2 e=vec2(.012,.018);vec3 c=(texture2D(tBack,u+e).rgb+texture2D(tBack,u-e).rgb+texture2D(tBack,u+vec2(e.x,-e.y)).rgb+texture2D(tBack,u+vec2(-e.x,e.y)).rgb)*.25;
    vec2 v=u-vec2(.5,.52);c=c*.78*(1.-.9*dot(v,v));float l=dot(c,vec3(.3,.55,.15));
    c=mix(c,vec3(.10,.17,.46)*(l*1.35+.06),cold);gl_FragColor=vec4(c+(texture2D(tNoise,gl_FragCoord.xy/512.).b-.5)*.012,1.);}`;

export type Pose = { /** meio da cartinha na tela, em px */ x: number; y: number; /** px por unidade */ k: number };
export type Clip = { x: number; y: number; w: number; h: number };
export function createArt(renderer: THREE.WebGLRenderer) {
  const flat = new THREE.Camera(), plane = new THREE.PlaneGeometry(2, 2), color = new THREE.Color();
  const quad = (body: string, extra: Record<string, THREE.IUniform>, blend = false) => {
    const uniforms = { tNoise: shared.tNoise, size: { value: new THREE.Vector2(CARD.win.w, CARD.win.h) }, from: { value: new THREE.Vector2() }, time: { value: 0 }, seed: { value: 0 }, ink: { value: new THREE.Vector3() }, ...extra };
    const material = new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, toneMapped: false, transparent: blend, ...(blend && { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }), vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: HEAD + body });
    const mesh = new THREE.Mesh(plane, material); mesh.frustumCulled = false; const scene = new THREE.Scene(); scene.add(mesh); return { scene, uniforms: uniforms as Record<string, THREE.IUniform> };
  };
  const small = document.createElement('canvas'), tiny = document.createElement('canvas'), street = new THREE.CanvasTexture(small); street.colorSpace = THREE.NoColorSpace;
  const back = quad(BACK, { tBack: { value: street }, cold: { value: 0 } }), halo = quad(HALO, { heat: { value: 0 } }, true), earth = quad(EARTH, { big: { value: 1 } }), night = quad(NIGHT, { motif: { value: 0 } });
  /** A câmera é sempre a mesma, então a bolinha maior aparece maior. */
  const stage = new THREE.Scene(), camera = new THREE.PerspectiveCamera(2 * Math.atan(BIG * 1.12 / 13) * 180 / Math.PI, 1, .5, 100); camera.position.set(0, 4.6, 12.2);
  const marbles = new Map<Glass, THREE.Mesh>();
  function marbleOf(look: Glass, radius: number) { let m = marbles.get(look); if (!m) { m = createMarble(look).mesh; m.scale.setScalar(radius); m.position.y = radius; stage.add(m); marbles.set(look, m); } marbles.forEach(o => { o.visible = o === m; }); return m; }
  const kept = { clear: true, viewport: new THREE.Vector4() };
  /** Área em px da tela, com o canto de cima como origem. */
  let height = 0, clip: Clip | null = null;
  function area(x: number, y: number, w: number, h: number) {
    renderer.setViewport(x, height - y - h, w, h); if (!clip) return true;
    const l = Math.max(x, clip.x), t = Math.max(y, clip.y), r = Math.min(x + w, clip.x + clip.w), b = Math.min(y + h, clip.y + clip.h); if (r - l < 1 || b - t < 1) return false;
    renderer.setScissor(l, height - b, r - l, b - t); return true;
  }
  const inkOf = (css: string, to: THREE.Vector3) => { color.set(css).convertLinearToSRGB(); to.set(color.r, color.g, color.b); };
  function drawMarble(look: Glass, radius: number, turn: number, roll: number) { const m = marbleOf(look, radius); m.rotation.set(.35, turn, .12 - roll); camera.lookAt(0, BIG * .96, 0); camera.updateProjectionMatrix(); renderer.clearDepth(); renderer.render(stage, camera); }
  return {
    /** Fotografa a rua que está no canvas agora, em miniatura: ampliada, ela vira um fundo desfocado. */
    backdrop() {
      const from = renderer.domElement, w = 96, h = Math.max(8, Math.round(w * from.height / Math.max(1, from.width))); Object.assign(small, { width: w, height: h }); Object.assign(tiny, { width: 18, height: Math.max(4, Math.round(18 * h / w)) });
      const a = small.getContext('2d')!, b = tiny.getContext('2d')!; a.drawImage(from, 0, 0, w, h); b.drawImage(small, 0, 0, tiny.width, tiny.height); a.imageSmoothingQuality = 'high'; a.drawImage(tiny, 0, 0, w, h); street.dispose(); street.needsUpdate = true;
    },
    /** Compila em segundo plano o que a tela vai usar, para ela abrir sem engasgo. */
    async prepare(looks: { look: Glass; radius: number }[]) {
      // Um por vez, com folga entre eles: em aparelho que não compila em paralelo o menu continua respondendo.
      for (const { look, radius } of looks) await renderer.compileAsync(marbleOf(look, radius), camera);
      for (const q of [back, halo, earth, night]) await renderer.compileAsync(q.scene, flat);
    },
    begin(cold: number) {
      const c = renderer.domElement; height = c.clientHeight; clip = null; kept.clear = renderer.autoClear; renderer.getViewport(kept.viewport); renderer.autoClear = false; renderer.setScissorTest(false);
      back.uniforms.cold.value = cold; area(0, 0, c.clientWidth, height); renderer.render(back.scene, flat);
    },
    end() { renderer.setScissorTest(false); renderer.setViewport(kept.viewport); renderer.autoClear = kept.clear; },
    /** Só dentro desta parte da tela, até `end`. */
    clip(to: Clip) { clip = to; renderer.setScissorTest(true); },
    /** Sombra ou fogo, atrás da moldura. */
    halo({ x, y, k }: Pose, heat: number, time: number, seed: number) {
      const l = 62, t = 128, w = CARD.w + 2 * l, h = CARD.h + t + 46, un = halo.uniforms; un.from.value.set(-l, -t); un.size.value.set(w, h); un.heat.value = heat; un.time.value = time; un.seed.value = seed;
      if (area(x - (CARD.w / 2 + l) * k, y - (CARD.h / 2 + t) * k, w * k, h * k)) renderer.render(halo.scene, flat);
    },
    /** Janela com a jogadeira: chão e bolinha girando. */
    shooter({ x, y, k }: Pose, look: Glass, radius: number, ink: string, turn: number, roll: number, seed: number) {
      const left = x - CARD.w / 2 * k, top = y - CARD.h / 2 * k, { win } = CARD; earth.uniforms.seed.value = seed; earth.uniforms.big.value = radius / 1.5; inkOf(ink, earth.uniforms.ink.value);
      if (area(left + win.x * k, top + win.y * k, win.w * k, win.h * k)) renderer.render(earth.scene, flat);
      if (area(left + (SPOT.x - SPOT.half) * k, top + (SPOT.y - SPOT.half) * k, SPOT.half * 2 * k, SPOT.half * 2 * k)) drawMarble(look, radius, turn, roll);
    },
    suprema({ x, y, k }: Pose, motif: number, time: number) {
      const { win } = CARD; night.uniforms.motif.value = motif; night.uniforms.time.value = time; night.uniforms.seed.value = .17 + motif * .31;
      if (area(x + (win.x - CARD.w / 2) * k, y + (win.y - CARD.h / 2) * k, win.w * k, win.h * k)) renderer.render(night.scene, flat);
    },
    /** Miniatura redonda para a fila. Copia do canvas logo depois de desenhar, antes de ele ir para a tela. */
    photo(to: HTMLCanvasElement, draw: { look: Glass; radius: number } | { motif: number }) {
      const ratio = renderer.getPixelRatio(), s = to.width / ratio; if ('look' in draw) {
        const fov = camera.fov; area(0, 0, s, s); renderer.clear(); camera.fov = 2 * Math.atan(draw.radius * 1.0 / 13) * 180 / Math.PI; camera.lookAt(0, draw.radius, 0); camera.updateProjectionMatrix(); const m = marbleOf(draw.look, draw.radius); m.rotation.set(.35, .6, .12); renderer.render(stage, camera); camera.fov = fov;
      } else { const z = s / 150, { win } = CARD; area(-(SPOT.x + 8 - win.x - 75) * z, -(SPOT.y + 6 - win.y - 75) * z, win.w * z, win.h * z); renderer.clear(); night.uniforms.motif.value = draw.motif; night.uniforms.time.value = 1.3; night.uniforms.seed.value = .17 + draw.motif * .31; renderer.render(night.scene, flat); }
      to.getContext('2d')!.drawImage(renderer.domElement, 0, 0, to.width, to.height, 0, 0, to.width, to.height);
    },
  };
}
