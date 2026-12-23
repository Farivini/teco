import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ProceduralHand, gripCenter, marbleRadius } from './model';

const canvas=document.querySelector<HTMLCanvasElement>('#hand-view')!;
const status=document.querySelector<HTMLElement>('#loading')!;
const bar=document.querySelector<HTMLElement>('#power')!;
const label=document.querySelector<HTMLElement>('#charge-value')!;
const button=document.querySelector<HTMLButtonElement>('#flick')!;
const resetButton=document.querySelector<HTMLButtonElement>('#reset')!;
const viewButton=document.querySelector<HTMLButtonElement>('#view-toggle')!;

function dirtMaterial(){
  const m=new THREE.MeshStandardMaterial({color:0x66442d,roughness:.93});
  m.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 dirtP;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ndirtP=position;');
    s.fragmentShader=`varying vec3 dirtP;
      float hash2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123);}
      float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),mix(hash2(i+vec2(0,1)),hash2(i+vec2(1,1)),f.x),f.y);}
    `+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec2 p=dirtP.xy;float coarse=n2(p*.16),fine=n2(p*5.5),grit=n2(p*14.);float n=coarse*.46+n2(p*.9)*.25+fine*.20+grit*.09;
      diffuseColor.rgb*=.46+n*.95;
      diffuseColor.rgb+=vec3(.043,.023,.013)*smoothstep(.60,.90,fine);
    `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      float relief=coarse*.085+fine*.022+grit*.01;
      vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);
      vec3 a=cross(sy,normal),b=cross(normal,sx);float det=dot(sx,a);
      normal=normalize(max(abs(det),1.e-9)*normal-sign(det)*(dFdx(relief)*a+dFdy(relief)*b));
    `);
  };m.customProgramCacheKey=()=> 'hand-stage-dirt';return m;
}

function createMarble(radius:number){
  const group=new THREE.Group();
  // An actual inner glass ribbon inside the transparent shell.
  const geometry=new THREE.BufferGeometry();const points:number[]=[],indices:number[]=[];
  const rows=44,cols=12;
  for(let y=0;y<=rows;y++){
    const p=-Math.PI/2+y/rows*Math.PI;
    for(let x=0;x<=cols;x++){
      const a=(x/cols-.5)*1.08+Math.sin(p*2.1)*.73;
      points.push(radius*.82*Math.cos(p)*Math.cos(a),radius*.91*Math.sin(p),radius*.82*Math.cos(p)*Math.sin(a));
    }
  }
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){let a=r*(cols+1)+c,b=a+cols+1;indices.push(a,b,a+1,a+1,b,b+1);}
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));geometry.setIndex(indices);geometry.computeVertexNormals();
  for(let i=0;i<2;i++){const inner=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:i?0xffedc4:0x0c8f9f,side:THREE.DoubleSide,roughness:.2,metalness:.05}));inner.rotation.y=i*Math.PI+Math.PI*.49;group.add(inner);}
  const shell=new THREE.Mesh(new THREE.SphereGeometry(radius,40,32),new THREE.MeshPhysicalMaterial({color:0x7ed8cb,envMapIntensity:1.35,metalness:0,roughness:.075,ior:1.45,transmission:.90,thickness:radius*1.65,attenuationColor:new THREE.Color('#58bcaf'),attenuationDistance:radius*5}));
  group.add(shell);group.castShadow=true;return group;
}

async function run(){
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.94;
  const scene=new THREE.Scene();scene.background=new THREE.Color('#8e7861');
  scene.fog=new THREE.Fog('#8e7861',80,260);
  const pmrem=new THREE.PMREMGenerator(renderer);
  const room=new RoomEnvironment();const env=pmrem.fromScene(room,.04);scene.environment=env.texture;scene.environmentIntensity=.29;room.dispose();pmrem.dispose();
  const camera=new THREE.PerspectiveCamera(50,1,.1,450);
  const sun=new THREE.DirectionalLight('#ffe0b4',3.0);sun.position.set(-28,29,9);sun.castShadow=true;
  sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.left=-26;sun.shadow.camera.right=26;sun.shadow.camera.top=26;sun.shadow.camera.bottom=-26;sun.shadow.camera.near=1;sun.shadow.camera.far=100;sun.shadow.normalBias=.02;sun.shadow.bias=-.00012;
  sun.target.position.set(0,1,0);scene.add(sun,sun.target);
  const fill=new THREE.HemisphereLight('#bbd4ff','#76523f',.68);scene.add(fill);
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(550,550),dirtMaterial());floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
  const hand=new ProceduralHand();scene.add(hand.root);
  const marble=createMarble(marbleRadius);scene.add(marble);marble.position.copy(gripCenter);
  const dotGroup=new THREE.Group();scene.add(dotGroup);
  const dotGeo=new THREE.CircleGeometry(.12,20);dotGeo.rotateX(-Math.PI/2);
  for(let i=0;i<4;i++){const dot=new THREE.Mesh(dotGeo,new THREE.MeshBasicMaterial({color:'#fff0c6',transparent:true,opacity:1-i*.17}));dot.position.set(gripCenter.x,.025,-11-i*3);dot.scale.setScalar(1-i*.13);dotGroup.add(dot);}
  await RAPIER.init();
  const world=new RAPIER.World({x:0,y:-9.81,z:0});world.timestep=1/240;
  world.createCollider(RAPIER.ColliderDesc.cuboid(3,.005,3).setTranslation(0,-.005,0).setFriction(.65).setRestitution(.2));
  const body=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setCcdEnabled(true).setLinearDamping(1.25).setAngularDamping(.55));
  world.createCollider(RAPIER.ColliderDesc.ball(marbleRadius/100).setDensity(2500).setFriction(.4).setRestitution(.46),body);body.setEnabled(false);
  let phase:'ready'|'charge'|'flick'|'roll'='ready',pressAt=0,releaseAt=0,charge=0,acc=0,last=performance.now(),side=false,dirty=true,pointer:number|null=null;
  const power=(value:number)=>{bar.style.width=(value*100).toFixed(0)+'%';label.textContent=(value*100).toFixed(0)+'%';};
  function reset(){phase='ready';charge=0;hand.pose(0,0);hand.root.position.set(0,0,0);marble.position.copy(gripCenter);marble.quaternion.identity();body.setEnabled(false);dotGroup.visible=true;power(0);button.textContent='Segure e solte';status.dataset.phase='ready';dirty=true;}
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.65,Math.sqrt(1200000/(w*h))));
    renderer.setSize(w,h,false);camera.aspect=w/h;
    camera.fov=w/h<.8?54:46;
    camera.updateProjectionMatrix();dirty=true;
  }
  function updateCamera(){
    const portrait=camera.aspect<.8;
    if(side){camera.position.set(portrait?-28:-26,portrait?13:11,portrait?14:11);camera.lookAt(0,3,-2);}
    else{camera.position.set(portrait?-4.3:-4.8,portrait?14:11.5,portrait?28:25);camera.lookAt(portrait?-.7:-1.5,3.1,-15);}
  }
  function down(e:PointerEvent){
    if(e.button!==0||pointer!==null)return;
    if(phase==='roll'){reset();}
    if(phase!=='ready')return;
    pointer=e.pointerId;(e.currentTarget as HTMLElement).setPointerCapture(pointer);
    phase='charge';pressAt=performance.now();status.dataset.phase='charge';button.textContent='Solte para o teco';e.preventDefault();
  }
  function up(e:PointerEvent){
    if(pointer!==e.pointerId)return;pointer=null;
    if(phase!=='charge')return;
    charge=Math.min(1,Math.max(.12,(performance.now()-pressAt)/1000));
    releaseAt=performance.now();phase='flick';status.dataset.phase='flick';button.textContent='Teco!';power(charge);e.preventDefault();
  }
  function cancel(e:PointerEvent){if(pointer===e.pointerId){pointer=null;reset();}}
  for(const target of [canvas,button] as HTMLElement[]){
    target.addEventListener('pointerdown',down);target.addEventListener('pointerup',up);target.addEventListener('pointercancel',cancel);target.addEventListener('lostpointercapture',cancel);
  }
  // Keyboard is useful for an accessibility check and desktop feedback.
  button.addEventListener('keydown',e=>{if((e.key===' '||e.key==='Enter')&&!e.repeat&&phase==='ready'){e.preventDefault();phase='charge';pressAt=performance.now();status.dataset.phase='charge';}});
  button.addEventListener('keyup',e=>{if((e.key===' '||e.key==='Enter')&&phase==='charge'){e.preventDefault();charge=Math.min(1,Math.max(.12,(performance.now()-pressAt)/1000));releaseAt=performance.now();phase='flick';status.dataset.phase='flick';}});
  resetButton.onclick=reset;viewButton.onclick=()=>{side=!side;viewButton.textContent=side?'Primeira pessoa':'Ver de lado';dirty=true;};
  window.addEventListener('resize',resize);resize(); reset();
  let maxRenderMs=0;
  function frame(now:number){
    const elapsed=Math.min(.08,(now-last)/1000);last=now;
    if(phase==='charge'){
      charge=Math.min(1,(now-pressAt)/1000);
      hand.pose(charge,0);hand.root.position.x=Math.sin(now*.045)*.035*charge;marble.position.copy(gripCenter).add(hand.root.position);power(charge);dirty=true;
    }else if(phase==='flick'){
      const t=(now-releaseAt)/100;
      hand.root.position.x=0;hand.pose(charge*(1-Math.min(1,t/.58)),0);marble.position.copy(gripCenter);
      if(t>=.58){
        body.setTranslation({x:marble.position.x/100,y:marble.position.y/100,z:marble.position.z/100},true);
        body.setRotation({x:0,y:0,z:0,w:1},true);body.setEnabled(true);
        body.setLinvel({x:0,y:-.10,z:-(.65+charge*1.35)},true);
        body.setAngvel({x:-(.65+charge*1.35)/(marbleRadius/100),y:0,z:0},true);
        phase='roll';status.dataset.phase='roll';dotGroup.visible=false;acc=0;button.textContent='Outro teco';
      }dirty=true;
    }else if(phase==='roll'){
      const ms=now-releaseAt,t=Math.min(1,ms/440);const afterContact=Math.max(0,ms-58);const extension=afterContact<65?afterContact/65:Math.max(0,1-(afterContact-65)/317);hand.pose(0,extension);hand.root.position.set(.8*t,.07*t,2.2*t);
      acc+=elapsed;while(acc>=world.timestep){world.step();acc-=world.timestep;}
      const p=body.translation(),r=body.rotation();marble.position.set(p.x*100,p.y*100,p.z*100);marble.quaternion.set(r.x,r.y,r.z,r.w);
      const vel=body.linvel();const active=Math.hypot(vel.x,vel.y,vel.z)>.012||t<1;dirty=dirty||active;
    }
    if(dirty){const start=performance.now();updateCamera();renderer.render(scene,camera);maxRenderMs=Math.max(maxRenderMs,performance.now()-start);dirty=false;
    status.dataset.ballZ=marble.position.z.toFixed(3);status.dataset.ballY=marble.position.y.toFixed(3);status.dataset.thumb=hand.thumb.rotation.y.toFixed(3);
    status.dataset.triangles=String(hand.skin.geometry.index!.count/3);
    status.dataset.renderMs=maxRenderMs.toFixed(2);}
    requestAnimationFrame(frame);
  }
  status.dataset.result='ok';requestAnimationFrame(frame);
}
run().catch(error=>{status.dataset.result='error';status.textContent='Falha ao abrir o estudo. Consulte o console.';console.error(error);});
