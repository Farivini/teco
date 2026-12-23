// Unidades SI. A ordem de cada vértice é coluna x, depois linha z.
const N=160,S=16,D=S/N,rad=.084,Z=-2.7,ring=.88,dt=1/240,PI=Math.PI;
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),sq=x=>x*x,len=(x,z)=>Math.sqrt(x*x+z*z);
const v3=(x,y,z)=>({x,y,z}),zero=v3(0,0,0),q=n=>Math.round(n*1e6)/1e6;
function rng(seed){let x=seed|0||1;return ()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296}}
function bump(x,z,r){let t=clamp(1-(x*x+z*z)/(r*r));return t*t*t}
function field(seed){
 const rand=rng(seed*317+83),h=new Float32Array((N+1)**2);
 const hills=[[(rand()<.5?-1:1)*(.23+rand()*.2),-1.22,.92,.035+rand()*.025]];
 for(let i=0;i<85;i++)hills.push([rand()*12-6,rand()*11-7,.52+rand()*1.25,(rand()-.43)*.128]);
 const sand=[[-.82,-1.52,.85],[1.15,-.36,1.05],[-.83,-3.61,.76]];
 for(let i=0;i<24;i++)sand.push([rand()*10-5,rand()*10-7,.53+rand()*.65]);
 for(let i=0;i<=N;i++)for(let j=0;j<=N;j++){
  let x=i*D-S/2,z=j*D-S/2,t=0;
  for(let a of hills)t+=bump(x-a[0],z-a[1],a[2])*a[3];
  h[i*(N+1)+j]=q((t+(rand()-.5)*.0007)*(1-.83*bump(x,z-Z,1.5))*(1-bump(x,z,.56)));
 }
 function height(x,z,values=h){
  let u=clamp((x+S/2)/D,0,N-.00001),v=clamp((z+S/2)/D,0,N-.00001),i=Math.floor(u),j=Math.floor(v),k=i*(N+1)+j;
  u-=i;v-=j;
  return (u+v<=1)?values[k]*(1-u-v)+values[k+N+1]*u+values[k+1]*v:values[k+N+2]*(u+v-1)+values[k+N+1]*(1-v)+values[k+1]*(1-u)
 }
 const soft=h.map((_,i)=>{let x=Math.floor(i/(N+1))*D-8,z=(i%(N+1))*D-8,a=0;for(let s of sand)a+=bump(x-s[0],z-s[1],s[2]);return clamp(a*1.65)});
 const rocks=[];
 function rock(x,z,r){rocks.push({x,y:height(x,z)-r*.17,z,r})}
 rock(.43,-1.19,.069);rock(-.59,-.94,.055);rock(-.84,-2.02,.063);rock(1.03,-2.61,.08);
 for(let i=0;i<110;i++){
  let x=q(rand()*9-4.5),z=q(rand()*8-6.2),r=q(.025+.062*rand());
  if(len(x,z-Z)<1.07||Math.abs(x)<.49&&z<.5&&z>-2||rocks.some(p=>len(p.x-x,p.z-z)<.21))continue;
  rock(x,z,r)
 }
 return {h,height,soft,rocks,seed}
}
const styles=[{speed:4.48,spread:0,spin:0},{speed:6.7,spread:.164,spin:43},{speed:3.86,spread:0,spin:0},{speed:3.68,spread:0,spin:34}];
const layout=[[0,0],[-.051,Z+.38],[-.46,Z+.16],[.39,Z+.10],[.18,Z-.09],[-.375,Z-.39],[.42,Z-.43]];
class Table{
 constructor(f,positions=layout){
  this.f=f;const w=this.w=new R.World(v3(0,-9.81,0));w.timestep=dt;
  const cfg=w.integrationParameters;cfg.maxCcdSubsteps=5;cfg.numSolverIterations=6;cfg.normalizedAllowedLinearError=.00015;
  this.queue=new R.EventQueue(true);this.kinds=new Map();
  const ground=w.createCollider(R.ColliderDesc.heightfield(N,N,f.h,v3(S,1,S),R.HeightFieldFlags.FIX_INTERNAL_EDGES).setFriction(.57).setRestitution(.13).setRestitutionCombineRule(R.CoefficientCombineRule.Min));
  this.kinds.set(ground.handle,-1);
  for(let a of f.rocks){
   let c=w.createCollider(R.ColliderDesc.ball(a.r).setTranslation(a.x,a.y,a.z).setFriction(.54).setRestitution(.52).setRestitutionCombineRule(R.CoefficientCombineRule.Min));
   this.kinds.set(c.handle,-2)
  }
  this.b=positions.map(([x,z],i)=>{
   let body=w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x,f.height(x,z)+rad+.0004,z).setCcdEnabled(true).setCanSleep(false));
   let c=w.createCollider(R.ColliderDesc.ball(rad).setMass(.055).setFriction(.30).setRestitution(.87).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS),body);
   body.sleep();this.kinds.set(c.handle,i);return {body,id:i,out:false,disabled:false,speed:0,quiet:0}
  });
  this.ticks=0;this.running=false;this.steer=0;this.mode=0;this.hits=[];this.scored=0;
 }
 fire(angle,power,mode,round){
  let s=styles[mode],random=rng(Math.imul(this.f.seed+round,0x45d9f3b)),theta=angle+s.spread*(random()*2-1);
  let speed=s.speed*(.24+.76*power),spin=s.spin*(mode===1?random()*2-1:1),vx=q(Math.sin(theta)*speed),vz=q(-Math.cos(theta)*speed);
  let body=this.b[0].body;
  body.setLinvel(v3(vx,0,vz),true);body.setAngvel(v3(.90*vz/rad,q(spin),-.90*vx/rad),true);
  this.mode=mode;this.scored=0;this.running=true;this.ticks=0;this.steer=0;this.hits=[];
  for(let b of this.b){b.quiet=0;b.speed=0}
  return {theta,speed,spin}
 }
 step(){
  if(!this.running)return;
  let f=this.f;this.ticks++;
  for(let b of this.b){
   if(b.disabled||b.body.isSleeping())continue;
   let m=b.body,p=m.translation(),v=m.linvel(),a=m.angvel(),s=len(v.x,v.z);
   let gap=p.y-rad-f.height(p.x,p.z);
   if(gap<.003&&v.y<.9){
    const loose=f.height(p.x,p.z,f.soft),firm=!b.id&&this.mode===2;
    let decel=(firm?1.06:1.23)+loose*1.37;
    // Perdas por rolamento no contato. Atenua translação e rotação juntas.
    const k=Math.max(0,1-decel*dt/Math.max(.00001,s));
    let x=v.x*k,z=v.z*k,wy=a.y*(1-dt*1.6);
    if(firm&&s>.06){
     let e=.037,g=.72*9.81*dt/(2*e);
     x+=g*(f.height(p.x+e,p.z)-f.height(p.x-e,p.z));z+=g*(f.height(p.x,p.z+e)-f.height(p.x,p.z-e))
    }
    if(!b.id&&s>.10){
     if(this.mode===3&&this.steer)wy+=(this.steer*60-wy)*dt*21;
     let spin=wy*dt*.034;
     x-=v.z*spin;z+=v.x*spin
    }
    m.setLinvel(v3(x,v.y,z),true);m.setAngvel(v3(a.x*k,wy,a.z*k),true)
   }
  }
  // Subdivisão local só no contato iminente. O relógio de jogo permanece a 240 Hz.
  let close=false;
  for(let b of this.b){
   if(b.disabled||b.body.isSleeping())continue;
   let p=b.body.translation(),v=b.body.linvel();
   if(v.y<-.75&&p.y-f.height(p.x,p.z)<rad+.05)close=true;
   for(let other of this.b){
    if(b===other||other.disabled)continue;
    let r=other.body.translation();
    if(sq(p.x-r.x)+sq(p.z-r.z)<sq(2*rad+.058)){close=true;break}
   }
   if(!close)for(let r of f.rocks)if(sq(p.x-r.x)+sq(p.z-r.z)<sq(rad+r.r+.032)){close=true;break}
   if(close)break
  }
  const steps=close?6:1;
  this.w.timestep=dt/steps;
  for(let sub=0;sub<steps;sub++){
  this.w.step(this.queue);
  this.queue.drainCollisionEvents((u,v,start)=>{
   if(!start)return;
   let a=this.kinds.get(u),b=this.kinds.get(v);
   if(a===-1||b===-1)return;
   let s=Math.max(this.b[a]?.speed||0,this.b[b]?.speed||0);
   if(s>.15)this.hits.push({type:a<0||b<0?'rock':'glass',a,b,s,t:this.ticks})
  });
  }
  let done=true;
  for(let b of this.b){
   if(b.disabled||b.body.isSleeping())continue;
   let m=b.body,p=m.translation(),v=m.linvel();b.speed=Math.sqrt(v.x*v.x+v.y*v.y+v.z*v.z);
   if(b.id&&!b.out&&len(p.x,p.z-Z)>ring+rad){b.out=true;this.scored++;this.hits.push({type:'goal',b:b.id,t:this.ticks,combo:this.scored})}
   if(Math.abs(p.x)>6.65||Math.abs(p.z)>6.65){
    m.setEnabled(false);b.disabled=true;continue
   }
   b.quiet=b.speed<.020&&p.y-f.height(p.x,p.z)<rad+.003?b.quiet+1:0;
   if(b.quiet>19){m.setLinvel(zero,true);m.setAngvel(zero,true);b.speed=0;m.sleep()}
   else done=false
  }
  if(done){this.running=false;this.steer=0}
 }
 next(){
  for(let b of this.b)if(b.out){b.disabled=true;b.body.setEnabled(false)}
  const b=this.b[0],p=b.body.translation();
  if(b.disabled||len(p.x,p.z-Z)>3.65){
   b.body.setTranslation(v3(0,this.f.height(0,0)+rad+.0004,0),true);b.body.setEnabled(true);b.disabled=false;
   b.body.setLinvel(zero,true);b.body.setAngvel(zero,true)
  }
  b.speed=0
 }
 free(){this.queue.free();this.w.free()}
}
