import * as THREE from 'three';
import { ellipsoid, segment, surface, evaluate, type Form, type Point } from './surface.ts';

const V = (p: Point) => new THREE.Vector3(...p);
type Digit = { id: number; points: Point[]; widths: number[]; depth: number[]; nail: Point; nailSize: [number, number]; nailDirection: Point };
const digits: Digit[] = [
  { id:1, points:[[-2.0,2.9,-3.3],[-3.0,3.9,-5.0],[-2.9,5.0,-5.7],[-1.78,5.51,-5.20]], widths:[.98,.89,.78],depth:[.98,.85,.78],nail:[-2.15,5.48,-5.21],nailSize:[.69,.57],nailDirection:[-.06,.66,.75] },
  { id:2, points:[[-2.9,2.45,-1.70],[-4.0,3.65,-2.75],[-3.65,4.70,-1.16],[-1.89,4.96,-1.16]],widths:[.98,.95,.83],depth:[1.05,.91,.85],nail:[-2.05,4.99,-1.15],nailSize:[.80,.66],nailDirection:[.03,.37,.93] },
  { id:3, points:[[-2.85,1.65,.38],[-4.13,2.3,-.42],[-3.90,3.34,.90],[-2.18,3.78,1.40]],widths:[.92,.88,.78],depth:[.99,.87,.80],nail:[-2.31,3.79,1.36],nailSize:[.76,.61],nailDirection:[.04,.32,.95] },
  { id:4, points:[[-2.15,1.3,2.34],[-3.88,1.48,1.76],[-3.65,2.09,3.20],[-2.30,2.38,3.65]],widths:[.78,.73,.67],depth:[.81,.71,.65],nail:[-2.45,2.40,3.62],nailSize:[.66,.51],nailDirection:[.05,.30,.95] },
  { id:5, points:[[2.39,3.02,1.48],[1.48,4.55,-1.69],[.99,5.05,-3.03],[-.20,5.17,-3.81]],widths:[1.43,1.02,.92],depth:[1.40,.98,.82],nail:[.10,5.25,-3.65],nailSize:[.67,.65],nailDirection:[.77,.28,-.57] },
];
export const gripCenter = new THREE.Vector3(-.31,5.36,-5.42);
export const marbleRadius = .84;

function skinForms() {
  const f: Form[] = [];
  // Forearm, wrist, hypothenar (little-finger heel), palm and thenar eminence.
  const armAxis = V([.63,.015,1]), upper = V([0,1,0]);
  f.push(ellipsoid([7.6,2.95,16.3],[11.8,2.73,2.72],.85,0,armAxis,upper));
  f.push(ellipsoid([4.8,2.58,10.65],[6.0,2.28,2.14],.85,0,armAxis,upper));
  f.push(ellipsoid([2.35,2.23,5.95],[3.45,1.94,1.91],.75,0,armAxis,upper));
  f.push(ellipsoid([.37,2.25,1.30],[2.60,2.20,3.87],.85));
  f.push(ellipsoid([-.70,1.68,2.62],[1.95,1.68,2.13],.58));
  f.push(ellipsoid([.98,2.71,-1.16],[2.55,2.48,2.83],.65));
  f.push(ellipsoid([1.96,3.40,-.78],[1.90,2.55,2.15],.63));
  f.push(ellipsoid([-.93,2.33,-2.61],[1.73,1.87,2.44],.52));
  for(const d of digits){
    for(let i=0;i<3;i++){
      const a=d.points[i],b=d.points[i+1];
      f.push(segment(a,b,d.widths[i],d.depth[i],i===0?.45:.28,d.id,V(d.nailDirection)));
      if(i>0)f.push(ellipsoid(a,[d.widths[i]*.92,d.depth[i]*.92,d.widths[i]*.93],.22,d.id));
    }
    const end=d.points[3];
    f.push(ellipsoid(end,[d.widths[2]*.88,d.depth[2]*.94,d.widths[2]*.90],.20,d.id));
  }
  return f;
}

const skinVertex = {
  vary: 'varying vec3 skinPoint;',
  begin: '#include <begin_vertex>\nskinPoint=position;'
};
function skinMaterial() {
  const mat = new THREE.MeshStandardMaterial({ color: 0x9e5634, roughness:.57, metalness:0, side:THREE.FrontSide });
  mat.onBeforeCompile = shader => {
    shader.vertexShader = skinVertex.vary+'\n'+shader.vertexShader.replace('#include <begin_vertex>',skinVertex.begin);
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
       diffuseColor.rgb*=vec3(.94+warmth*.11,.91+broad*.13,.89+broad*.10);
       diffuseColor.rgb*=1.-pore*.12-sand*.075;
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
       diffuseColor.rgb *= 1.-clamp(fold*.23,0.,.27);
    `).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+smoothNoise(skinPoint*25.)*.17-.055,.38,.78);
    `);
  };
  mat.customProgramCacheKey=()=> 'teco-procedural-skin-01';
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
    p.addScaledVector(normal,hi+.025+.037*(1-t*t));
    pos.push(...p);
    const edge=THREE.MathUtils.smoothstep(t,.73,1),tip=THREE.MathUtils.smoothstep(x,.68,1);
    const color=new THREE.Color('#a76452').lerp(new THREE.Color('#dcb59c'),edge*.14+tip*.20);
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
    this.addWeights(geom);
    this.skin=new THREE.SkinnedMesh(geom,skinMaterial());
    this.skin.add(rootBone);this.skin.bind(new THREE.Skeleton(this.bones));
    this.skin.frustumCulled=false;this.skin.castShadow=true;this.skin.receiveShadow=true;
    this.root.add(this.skin);
    for(const d of digits){
      const geo=nailGeometry(forms,d);
      this.addWeights(geo);
      const nail=new THREE.SkinnedMesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.42,metalness:0,side:THREE.DoubleSide}));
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
