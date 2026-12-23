import * as THREE from 'three';
import { ellipsoid, segment, surface, evaluate, type Form, type Point } from './surface.ts';

const V = (p: Point) => new THREE.Vector3(...p);
type Digit = { id: number; points: Point[]; widths: number[]; depth: number[]; nail: Point; nailSize: [number, number]; nailDirection: Point };
// Rest pose in centimetres: right fist supported on the ulnar edge.
// The three lower fingertips fold inward against the palm instead of splaying.
// The index hook and the retracted thumb leave a small pocket for the shooter.
const digits: Digit[] = [
  { id:1, points:[[-2.0,3.1,-3.0],[-2.93,4.07,-4.65],[-2.70,5.35,-5.32],[-1.64,5.72,-5.13]],
    widths:[1.00,.90,.80],depth:[1.02,.88,.75],nail:[-2.00,5.56,-5.14],nailSize:[.56,.46],nailDirection:[-.11,.59,.80] },
  { id:2, points:[[-2.69,2.48,-1.25],[-3.90,3.66,-2.66],[-3.06,4.81,-2.15],[-1.42,5.16,-1.90]],
    widths:[1.02,1.00,.88],depth:[1.05,.95,.82],nail:[-1.68,5.12,-1.96],nailSize:[.62,.49],nailDirection:[-.10,.31,.95] },
  { id:3, points:[[-2.60,1.92,.40],[-3.93,2.78,-.71],[-3.08,3.72,-.46],[-1.57,4.32,-.11]],
    widths:[.98,.94,.84],depth:[1.00,.89,.78],nail:[-1.87,4.28,-.18],nailSize:[.59,.46],nailDirection:[-.06,.27,.96] },
  { id:4, points:[[-2.05,1.24,2.02],[-3.53,1.80,1.22],[-2.94,2.62,1.57],[-1.90,3.27,1.99]],
    widths:[.82,.79,.70],depth:[.84,.76,.68],nail:[-2.10,3.22,1.95],nailSize:[.51,.40],nailDirection:[-.09,.48,.87] },
  { id:5, points:[[2.22,3.10,1.14],[1.99,4.79,-1.81],[1.17,5.45,-3.37],[.05,5.43,-4.25]],
    widths:[1.56,1.13,.89],depth:[1.46,1.03,.78],nail:[.28,5.50,-4.11],nailSize:[.62,.50],nailDirection:[.81,.12,-.57] },
];
export const gripCenter = new THREE.Vector3(-.32,5.41,-5.82);
export const marbleRadius = .84;

function skinForms() {
  const f: Form[] = [];
  // Anatomical mass, from the flexor forearm to the palm heel.
  const armAxis = V([.66,.045,1]), upper = V([0,1,0]);
  f.push(ellipsoid([7.72,3.04,16.65],[11.8,2.80,2.91],.90,0,armAxis,upper));
  f.push(ellipsoid([5.87,2.75,12.57],[6.0,2.55,2.42],.85,0,armAxis,upper));
  f.push(ellipsoid([3.43,2.20,7.40],[4.10,1.96,1.95],.70,0,armAxis,upper));
  f.push(ellipsoid([2.26,2.10,5.35],[2.84,1.95,1.86],.60,0,armAxis,upper));
  // Two gentle longitudinal bulges and the radial wrist prominence.
  f.push(ellipsoid([5.35,3.52,11.48],[5.00,1.34,1.35],.42,0,armAxis,upper));
  f.push(ellipsoid([3.51,2.58,5.74],[1.95,1.26,1.12],.48,0,armAxis,upper));
  f.push(ellipsoid([.18,2.12,1.23],[2.43,2.02,3.85],.77));
  f.push(ellipsoid([-.40,1.57,2.14],[2.05,1.56,2.28],.54)); // hypothenar
  f.push(ellipsoid([.97,2.78,-1.08],[2.30,2.47,2.87],.61)); // palm
  f.push(ellipsoid([1.98,3.74,-1.07],[1.99,2.88,2.70],.58)); // thenar
  f.push(ellipsoid([-.99,2.37,-2.46],[1.82,1.91,2.48],.47));
  for(const d of digits){
    for(let i=0;i<3;i++){
      const a=d.points[i],b=d.points[i+1];
      f.push(segment(a,b,d.widths[i],d.depth[i],i===0?.40:.33,d.id,V(d.nailDirection)));
      if(i>0)f.push(ellipsoid(a,[d.widths[i]*.94,d.depth[i]*.89,d.widths[i]*.94],.24,d.id));
    }
    const end=d.points[3];
    f.push(ellipsoid(end,[d.widths[2]*.88,d.depth[2]*.94,d.widths[2]*.90],.20,d.id));
  }
  return f;
}

const skinVertex = {
  vary: 'varying vec3 skinPoint; varying float skinAO;',
  begin: '#include <begin_vertex>\nskinPoint=position; skinAO=skinOcclusion;'
};
function skinMaterial() {
  const mat = new THREE.MeshPhysicalMaterial({color:0x92573c,roughness:.48,metalness:0,clearcoat:.16,clearcoatRoughness:.46,side:THREE.FrontSide});
  mat.onBeforeCompile = shader => {
    shader.vertexShader = skinVertex.vary+'\nattribute float skinOcclusion;\n'+shader.vertexShader.replace('#include <begin_vertex>',skinVertex.begin);
    shader.fragmentShader = skinVertex.vary + `
      float h3(vec3 q){return fract(sin(dot(q,vec3(127.1,311.7,74.7)))*43758.5453);}
      float smoothNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
      float crease(vec3 p,vec3 a,vec3 b,float width){vec3 v=b-a;float t=clamp(dot(p-a,v)/dot(v,v),0.,1.);return exp(-pow(length(p-(a+t*v))/width,2.));}
    ` + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
       vec3 p=skinPoint;
       float broad=smoothNoise(p*1.35), fine=smoothNoise(p*34.), grain=h3(floor(p*91.));
       float warmth=smoothstep(0.35,0.85,broad);
       float pore=smoothstep(.67,.92,fine);
       float sand=smoothstep(.90,.99,grain)*smoothstep(.60,.85,smoothNoise(p*5.));
       diffuseColor.rgb*=vec3(.90+warmth*.17,.86+broad*.20,.86+broad*.17)*skinAO;
       diffuseColor.rgb*=1.-pore*.045-sand*.026;
       float heel=smoothstep(0.1,2.6,p.z)*(1.-smoothstep(-1.,3.7,p.x));
       diffuseColor.rgb+=vec3(.038,.012,.012)*heel;
       float fold=0.;
       fold+=crease(p,vec3(1.5,4.4,3.5),vec3(.4,4.22,1.75),.16);
       fold+=crease(p,vec3(.4,4.22,1.75),vec3(.4,4.12,-.2),.15);
       fold+=crease(p,vec3(-.5,4.65,3.4),vec3(1.25,4.55,4.8),.11);
       fold+=crease(p,vec3(1.25,4.55,4.8),vec3(3.2,4.55,5.4),.11);
       // Wrist folds and curved palm lines, anchored to the resting surface.
       float arm=p.z-.42*p.x;
       float wristMask=smoothstep(2.5,4.1,arm)*(1.-smoothstep(7.,9.,arm))*smoothstep(2.8,4.,p.y);
       float curve=arm+.24*sin(p.x*1.5)+.12*p.x*p.x;
       fold+=wristMask*(exp(-pow((curve-4.95)/.075,2.))+.52*exp(-pow((curve-5.48)/.13,2.)));
       float palmMask=smoothstep(3.0,4.35,p.y)*(1.-smoothstep(4.,5.0,p.y))*smoothstep(-2.5,-1.0,p.x)*(1.-smoothstep(.7,2.0,p.x));
       fold+=palmMask*exp(-pow((p.x-.18-.23*p.z-.17*sin(p.z*1.1))/.09,2.));
       float fingerMask=(1.-smoothstep(-3.1,-1.6,p.x))*smoothstep(1.5,3.0,p.y);
       float linePhase=p.z+.24*sin(p.y*1.1)+.14*sin(p.x*2.7);
       float line=abs(fract(linePhase*1.12)-.50);
       fold+=fingerMask*exp(-pow(line/.072,2.))*.28;
       // Fine surface creases follow skin tension; no mapped texture.
       float stretched=p.z-.60*p.x+.13*sin(p.y*4.7);
       float fineFold=(1.-smoothstep(.015,.16,abs(fract(stretched*5.2+broad*.35)-.5)));
       float microWrinkle=fineFold*(.22+fingerMask*.6+wristMask*.40);
       float armMask=smoothstep(6.,9.,p.z)*smoothstep(4.0,5.0,p.y)*(1.-smoothstep(19.,24.,p.z));
       float vein=exp(-pow((p.x-.58*p.z+.85+.25*sin(p.z*.8))/.23,2.))*armMask;
       diffuseColor.rgb*=1.-clamp(fold*.24,0.,.28)-microWrinkle*.027;
       diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.75,1.03,.98),vein*.30);

    `).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+fine*.11-.025+fold*.08,.34,.72);
    `).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        // Surface-gradient bump mapping in centimetres. Skin detail stays attached when skinned.
        float relief=(fine-.5)*.0045+(broad-.5)*.018-fold*.018-microWrinkle*.0035;
        vec3 sX=dFdx(-vViewPosition),sY=dFdy(-vViewPosition);
        vec3 r1=cross(sY,normal),r2=cross(normal,sX);
        float det=dot(sX,r1);
        normal=normalize(max(abs(det),1.e-9)*normal-sign(det)*(dFdx(relief)*r1+dFdy(relief)*r2));
    `);
  };
  mat.customProgramCacheKey=()=> 'teco-procedural-skin-02';
  return mat;
}

function nailGeometry(forms: Form[], d: Digit) {
  const center=V(d.nail), normal=V(d.nailDirection).normalize();
  const along=V(d.points[3]).sub(V(d.points[2])).normalize();
  along.addScaledVector(normal,-along.dot(normal)).normalize();
  const across=new THREE.Vector3().crossVectors(normal,along).normalize();
  const pos:number[]=[],col:number[]=[],idx:number[]=[];
  const rings=9,sectors=36;
  for(let r=0;r<=rings;r++)for(let i=0;i<=sectors;i++){
    const theta=i/sectors*2*Math.PI,t=r/rings;
    // Rounded rectangular nail, tapering at the free edge.
    const x=Math.sign(Math.cos(theta))*Math.abs(Math.cos(theta))**.68*t;
    const y=Math.sign(Math.sin(theta))*Math.abs(Math.sin(theta))**.72*t;
    const p=center.clone().addScaledVector(along,x*d.nailSize[0]).addScaledVector(across,y*d.nailSize[1]*(1-.10*x));
    let lo=-.43,hi=1.7;
    for(let j=0;j<18;j++){const mid=(lo+hi)*.5;if(evaluate(forms.filter(f=>f.digit===d.id),p.clone().addScaledVector(normal,mid))<0)lo=mid;else hi=mid;}
    p.addScaledVector(normal,hi+.008+.012*(1-t*t));
    pos.push(...p);
    const edge=THREE.MathUtils.smoothstep(t,.73,1),tip=THREE.MathUtils.smoothstep(x,.68,1);
    const color=new THREE.Color('#a46652').lerp(new THREE.Color('#e1bba1'),edge*.08+tip*.36);
    col.push(color.r,color.g,color.b);
  }
  for(let r=0;r<rings;r++)for(let i=0;i<sectors;i++){
    const a=r*(sectors+1)+i,b=a+sectors+1;
    if(r>0)idx.push(a,b,a+1);
    idx.push(a+1,b,b+1);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(col,3));geo.setIndex(idx);geo.computeVertexNormals();
  return geo;
}

function smooth(a:number,b:number,x:number){const t=THREE.MathUtils.clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);}

export class ProceduralHand {
  readonly root=new THREE.Group();
  readonly skin:THREE.SkinnedMesh;
  readonly bones:THREE.Bone[];
  readonly thumb=new THREE.Bone();
  readonly index=new THREE.Bone();
  readonly nails:THREE.Mesh[]=[];
  constructor(){
    const forms=skinForms();
    const geom=surface(forms,.25);
    const rootBone=new THREE.Bone();
    this.thumb.position.set(1.68,4.00,-1.13);
    this.index.position.set(-2.52,3.55,-3.65);
    rootBone.add(this.thumb,this.index);this.bones=[rootBone,this.thumb,this.index];
    // Local visibility from the same implicit anatomy, to emphasize the gaps between digits.
    const positions=geom.getAttribute('position'),normals=geom.getAttribute('normal');
    const occlusion=new Float32Array(positions.count),p=new THREE.Vector3(),n=new THREE.Vector3(),q=new THREE.Vector3();
    for(let i=0;i<positions.count;i++){
      p.fromBufferAttribute(positions,i);n.fromBufferAttribute(normals,i);
      let shade=0;
      for(const d of [.24,.52,.90]){
        const distance=evaluate(forms,q.copy(p).addScaledVector(n,d));
        shade+=THREE.MathUtils.clamp(1-distance/d,0,1);
      }
      occlusion[i]=1-.40*shade/3;
    }
    geom.setAttribute('skinOcclusion',new THREE.BufferAttribute(occlusion,1));
    this.addWeights(geom);
    this.skin=new THREE.SkinnedMesh(geom,skinMaterial());
    this.skin.add(rootBone);this.skin.bind(new THREE.Skeleton(this.bones));
    this.skin.frustumCulled=false;this.skin.castShadow=true;this.skin.receiveShadow=true;
    this.root.add(this.skin);
    for(const d of digits){
      const geo=nailGeometry(forms,d);
      this.addWeights(geo);
      const nail=new THREE.SkinnedMesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.37,metalness:0,side:THREE.DoubleSide}));
      this.root.add(nail);nail.bind(this.skin.skeleton,this.skin.bindMatrix);nail.frustumCulled=false;
      nail.castShadow=false; nail.receiveShadow=true;this.nails.push(nail);
    }
  }
  private addWeights(geom:THREE.BufferGeometry){
    const indices:number[]=[],weights:number[]=[];
    const positions=geom.getAttribute('position');
    for(let i=0;i<positions.count;i++){
      const x=positions.getX(i),y=positions.getY(i),z=positions.getZ(i);
      const thumb=smooth(-1.05,-.05,x)*smooth(2.7,4.75,y)*smooth(-.75,-3.35,z);
      const index=smooth(0,-1.8,x)*smooth(3.3,5.05,y)*smooth(-2.9,-4.7,z);
      const w0=Math.max(0,1-thumb-index),sum=w0+thumb+index;
      indices.push(0,1,2,0);weights.push(w0/sum,thumb/sum,index/sum,0);
    }
    geom.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(indices,4));
    geom.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
  }
  pose(charge:number,release:number){
    // Charge the distal thumb backwards, then extend it into the shot;
    // index relaxes slightly to open the route out of the grip.
    this.thumb.rotation.set(.035*charge+.08*release,+.15*charge-.48*release,-.06*charge-.10*release);
    this.index.rotation.set(-.035*charge-.18*release,.02*charge,.06*release);
  }
}
