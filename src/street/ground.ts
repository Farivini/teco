import * as THREE from 'three';
import { GROUND_TILE } from './bake.ts';
import { ARENA, CELL, CURB, height, LINE, RING, slope, STONE_SCALE, STONES } from './field.ts';
import { DAPPLE, MAX_MARBLES, patch, shared, SUN } from './light.ts';
import { LEAVES } from './scenery.ts';
import { SHADES } from './props.ts';
import { CAUSTIC } from './fx.ts';
import { on } from './fx-keys.ts';

/** Sombra, luz focada pelo vidro e contato das burquinhas, calculados analiticamente no chão. */
const MARBLES = /* glsl */`${on('caustica') ? CAUSTIC : ''}
  uniform vec4 marbles[${MAX_MARBLES}];uniform vec3 glass[${MAX_MARBLES}];uniform int marbleCount;
  vec3 marbleSun(vec3 p){vec3 c=vec3(1.);for(int i=0;i<${MAX_MARBLES};i++){if(i>=marbleCount)break;vec4 m=marbles[i];vec3 d=m.xyz-p;float t=dot(d,sunDir);if(t<-m.w||dot(d,d)>m.w*m.w*30.)continue;
      vec3 off=d-sunDir*t;float l=length(off)/m.w,soft=.10+.045*max(0.,t)/m.w;float s=1.-smoothstep(1.-soft,1.+soft,l);
${on('caustica') ? `      if(s<=0.)continue;float lens=causticAt((p.xz-m.xz)/m.w,max(0.,m.y-m.w-p.y)/m.w);
      // a terra come o azul e o verde: compensa em parte, e só o miolo da mancha clareia
      c=mix(c,vec3(.03)+lens*(glass[i]+.02)*vec3(1.6,2.6,4.6)+vec3(.10,.085,.06)*lens*smoothstep(1.,7.,lens),s);}return c;}` : `      // foco: mancha brilhante e colorida dentro da sombra
      vec2 q=(p.xz-m.xz)/m.w+sunDir.xz/length(sunDir.xz)*.95;float along=dot(q,sunDir.xz/length(sunDir.xz)),across=dot(q,vec2(-sunDir.z,sunDir.x)/length(sunDir.xz));
      float hot=exp(-(along*along*7.+across*across*16.)),wide=exp(-(along*along*2.2+across*across*4.5));
      float arc=exp(-pow((l-.62)/.10,2.))*.18;
      vec3 focus=glass[i]*(hot*4.2+wide*.60+arc)+vec3(1.,.9,.7)*pow(hot,3.)*2.2;
      c=mix(c,vec3(.03)+focus,s);}return c;}`}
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
  const far = [60, 240, 900, 3600, 16000], xs = lines(ARENA.x, ARENA.halfX, far), zs = lines(ARENA.z, ARENA.halfZ, far), pos: number[] = [], normal: number[] = [];
  for (const z of zs) for (const x of xs) { const s = slope(x, z), l = Math.hypot(s.x, 1, s.z); pos.push(x, height(x, z), z); normal.push(-s.x / l, 1 / l, -s.z / l); }
  // uma malha só para os pontos e um índice por pedaço: a câmera pula os que ficaram fora do quadro
  const w = xs.length, side = 60, position = new THREE.Float32BufferAttribute(pos, 3), normals = new THREE.Float32BufferAttribute(normal, 3), list: THREE.BufferGeometry[] = [];
  for (let z0 = 0; z0 + 1 < zs.length; z0 += side) for (let x0 = 0; x0 + 1 < w; x0 += side) {
    const index: number[] = [], box = new THREE.Box3(), v = new THREE.Vector3(), z1 = Math.min(z0 + side, zs.length - 1), x1 = Math.min(x0 + side, w - 1);
    for (let j = z0; j < z1; j++) for (let i = x0; i < x1; i++) { const a = j * w + i; index.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) box.expandByPoint(v.fromBufferAttribute(position, j * w + i));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', position); g.setAttribute('normal', normals); g.setIndex(index); g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); list.push(g);
  }
  return list;
}
/** Sombra de contato e sombra projetada das pedras e folhas: manchas macias coladas no chão, numa só chamada de desenho. O mapa de sombras só alcança a mão. */
function contacts() {
  const flat = Math.hypot(SUN.x, SUN.z), away = Math.atan2(SUN.z, -SUN.x), list: [x: number, z: number, along: number, across: number, turn: number, dark: number, sun: number][] = [];
  for (const { x, y, z, size } of STONES) {
    // quanto a pedra sobra do chão; a enterrada, rente, não faz sombra
    const over = y - height(x, z), r = size, top = over + size * STONE_SCALE[1]; if (over < 0) continue;
    list.push([x, z, r * 1.75, r * 1.55, 0, r < .22 ? .4 : .62, 0]);
    if (r < .22) continue; const reach = top * .92 * flat / SUN.y; list.push([x - SUN.x / flat * reach, z - SUN.z / flat * reach, r + reach, r * 1.02, away, .86, 1]);
  }
  for (const { x, z, turn, s } of LEAVES) list.push([x + 3 * s * Math.cos(turn), z - 3 * s * Math.sin(turn), 3.9 * s, 1.7 * s, turn, .6, 0]);
  list.push(...SHADES);
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { tDapple: shared.tDapple, sunDir: shared.sunDir },
    vertexShader: 'attribute vec2 dark;varying vec2 q;varying vec2 k;varying vec3 vPos;void main(){q=position.xz;k=dark;vec4 p=instanceMatrix*vec4(position,1.);vPos=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader: `varying vec2 q;varying vec2 k;varying vec3 vPos;${DAPPLE}void main(){float s=max(0.,1.-dot(q,q)),a=mix(s*s,smoothstep(0.,.55,s),k.y)*k.x;if(k.y>.5)a*=clamp(.14+dappleAt(vPos)*.34,0.,1.);gl_FragColor=vec4(.030,.017,.012,a);}`,
  });
  const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2); g.setAttribute('dark', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(l => [l[5], l[6]])), 2));
  const mesh = new THREE.InstancedMesh(g, material, list.length), up = new THREE.Vector3(), q = new THREE.Quaternion(), spin = new THREE.Quaternion(), y = new THREE.Vector3(0, 1, 0), m = new THREE.Matrix4();
  list.forEach(([x, z, along, across, turn], i) => { const s = slope(x, z); q.setFromUnitVectors(y, up.set(-s.x, 1, -s.z).normalize()).multiply(spin.setFromAxisAngle(y, turn)); mesh.setMatrixAt(i, m.compose(new THREE.Vector3(x, height(x, z) + .05, z), q, new THREE.Vector3(along, 1, across))); });
  mesh.frustumCulled = false; return mesh;
}
export function createGround() {
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9, metalness: 0 });
  patch(material, {
    key: 'ground',
    uniforms: { ring: { value: new THREE.Vector3(RING.x, RING.z, RING.radius) } },
    head: `uniform sampler2D tGround;uniform vec3 ring;${MARBLES}${CURB_LIGHT}
      vec2 gGrad;float gLit;float gChalk;
      /** O mesmo ladrilho em dois deslocamentos sorteados por região: o desenho não se repete. Cada um só pula quando seu peso é zero. */
      vec4 soil(vec2 u,float k){float i=k*9.,a=floor(i*.5+.5)*2.,b=floor(i*.5)*2.+1.,w=1.-abs(i-a);
        vec4 p=texture2D(tGround,u+sin(vec2(3.1,7.7)*a)*3.),q=texture2D(tGround,u+sin(vec2(3.1,7.7)*b)*3.);return mix(q,p,smoothstep(.32,.68,w+(p.a-q.a)*.3));}
      /** Tom do grão para cor: fresta quase preta, pó marrom, grão claro acinzentado. */
      vec3 earth(float t){return mix(mix(vec3(.050,.028,.020),vec3(.228,.130,.089),smoothstep(-.05,.42,t)),vec3(.58,.42,.32),smoothstep(.34,1.05,t));}`,
    color: /* glsl */`
      vec2 g=vPos.xz;vec4 wide=texture2D(tNoise,g/310.+.2),mid=texture2D(tNoise,g/104.);
      float far=smoothstep(40.,230.,length(vViewPosition));
      vec4 s1=soil(g/${GROUND_TILE}.,wide.r),s2=texture2D(tGround,g/${(GROUND_TILE * 4.6).toFixed(1)}+.37,1.6);
      gGrad=(s1.xy-.5)*mix(1.,.6,far)+(s2.xy-.5)*mix(.22,.5,far);gLit=mix(s1.a,s1.a*.55+s2.a*.45,far);
      // só a cor varia em manchas largas: claro e escuro ficam para o relevo, que é o que desvia a bolinha
      vec3 dirt=earth((s1.b-.27)*1.35+.27*mix(.86,1.16,mid.b)+(s2.b-.27)*mix(.22,.60,far));
      dirt*=mix(vec3(1.06,.98,.93),vec3(.96,1.01,1.03),mid.r)*mix(.95,1.05,wide.a);
      // baixada escura e úmida, lombada clara e seca, e a encosta virada para o sol mais clara mesmo na sombra da copa
      vec2 tip=-vRestN.xz/vRestN.y;dirt*=mix(.60,1.30,smoothstep(-1.7,1.7,vPos.y))*(1.-1.5*dot(tip,sunDir.xz));
      // giz: pega no alto do grão e falha nas frestas
      vec2 rd=g-ring.xy,mark=abs(g-vec2(${LINE.x.toFixed(1)},${(LINE.z - 4).toFixed(1)}));float e=min(abs(length(rd)-ring.z),length(vec2(max(0.,mark.x-46.),mark.y)));gChalk=0.;vec2 gx=dFdx(g),gy=dFdy(g);float px=fwidth(e);
      if(e<5.){vec4 n1=textureGrad(tNoise,g/64.,gx/64.,gy/64.),n2=textureGrad(tNoise,g/19.,gx/19.,gy/19.);float wob=(n1.r-.5)*1.5+(n2.r-.5)*.5;
        e=min(abs(length(rd)-ring.z+wob),length(vec2(max(0.,mark.x-46.),mark.y+wob*.5)));
        float w=max(.30+.50*n1.b*n2.a+.34*n1.r,px*.8),body=1.-smoothstep(w*.25,w*1.7,e),dust=exp(-e*e/(w*w*5.));
        float hold=(gLit-.66)*.70+(s1.b-.27)*1.3+(textureGrad(tNoise,g/6.1,gx/6.1,gy/6.1).b-.5)*1.0+(n2.b-.5)*.5;
        gChalk=smoothstep(.38,.72,body*(.44+.42*n2.r)+hold*(.45+.75*body))*smoothstep(0.,.12,body)+.50*dust*smoothstep(.10,.42,hold);gChalk=min(gChalk,1.);}
      dirt=mix(dirt,vec3(.80,.735,.66)*(.80+.55*s1.b),gChalk*.92);
      ${on('cor') ? 'dirt=mix(vec3(dot(dirt,vec3(.2126,.7152,.0722))),dirt,.80)*vec3(1.,1.02,1.03);' : ''}diffuseColor.rgb=dirt;`,
    rough: 'roughnessFactor=mix(mix(.96,.78,s1.b),.95,far);',
    normal: 'normal=normalize((viewMatrix*vec4(normalize(vec3(-gGrad.x*1.7+vRestN.x/vRestN.y*2.1,1.,-gGrad.y*1.7+vRestN.z/vRestN.y*2.1)),0.)).xyz);',
    sun: 'dappleAt(vPos)*marbleSun(vPos)*curbSun(vPos)*mix(.42,1.12,gLit)',
    output: 'outgoingLight*=marbleContact(vPos)*curbContact(vPos);',
  });
  const ground = new THREE.Group(); for (const g of relief()) { const mesh = new THREE.Mesh(g, material); mesh.receiveShadow = true; mesh.renderOrder = 1; ground.add(mesh); } // depois da mão e do cenário: só paga pelos pixels que aparecem
  ground.add(contacts()); return ground;
}
