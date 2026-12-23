let ac,master,noiseBuffer,roll,rumble,enabled=true;
function audioOn(){
 try{
  if(!ac){
   ac=new (window.AudioContext||window.webkitAudioContext)();master=ac.createGain();master.connect(ac.destination);master.gain.value=enabled?.66:0;
   noiseBuffer=ac.createBuffer(1,ac.sampleRate,ac.sampleRate);
   let data=noiseBuffer.getChannelData(0),r=rng(924);
   for(let i=0;i<data.length;i++)data[i]=r()*2-1;
   let src=ac.createBufferSource();src.buffer=noiseBuffer;src.loop=true;
   roll=ac.createGain();roll.gain.value=0;rumble=ac.createBiquadFilter();rumble.type='bandpass';rumble.Q.value=.8;
   src.connect(rumble).connect(roll).connect(master);src.start()
  }
  if(ac.state==='suspended')ac.resume().catch(()=>{})
 }catch{}
}
function sound(f,d,g,noise=false,endFreq=f){
 if(!ac||!enabled||!master)return;
 let t=ac.currentTime,src=noise?ac.createBufferSource():ac.createOscillator(),gain=ac.createGain();
 if(noise){src.buffer=noiseBuffer;let filter=ac.createBiquadFilter();filter.frequency.value=f;filter.type='lowpass';src.connect(filter).connect(gain)}
 else{src.frequency.value=f;src.frequency.exponentialRampToValueAtTime(endFreq,t+d);src.connect(gain)}
 gain.gain.setValueAtTime(.00001,t);gain.gain.linearRampToValueAtTime(g,t+.0018);gain.gain.exponentialRampToValueAtTime(.00001,t+d);
 gain.connect(master);src.start(t);src.stop(t+d+.01)
}
function vibrate(n){try{navigator.vibrate?.(n)}catch{}}
function tap(force){sound(2900,.064,.65,true);sound(430,.08,.43,false,88);sound(1300,.043,.16);vibrate(10+Math.floor(13*force))}
function impact(h){
 let k=clamp(h.s/3,.14,1);
 if(h.type==='glass'){sound(2330,.157,.31*k);sound(3830,.10,.21*k);sound(6210,.05,.13*k);sound(4100,.021,.49*k,true)}
 else{sound(950,.104,.56*k,true);sound(606,.046,.14*k,false,204)}
 if(h.s>.55)vibrate(9)
}
function rolling(s,soft){
 if(!roll)return;rumble.frequency.value=140+s*110+soft*130;
 roll.gain.setTargetAtTime(Math.min(.18,s*.05)*(1+soft*.7),ac.currentTime,.024)
}
$('sound').onclick=()=>{
 enabled=!enabled;audioOn();if(master)master.gain.value=enabled?.66:0;
 $('sound').setAttribute('aria-pressed',String(enabled));$('waves').setAttribute('d',enabled?'M15 8q4 4 0 8m3-11q7 7 0 14':'M16 9l6 6m0-6-6 6')
};
$('stats').onclick=()=>{$('debug').hidden=!$('debug').hidden;$('stats').setAttribute('aria-pressed',String(!$('debug').hidden))};
const stylesUI=[...$('styles').children],homeText='Arraste para mirar · Segure e solte para o teco';
const tips=['Preciso · Força média','Força máxima · Direção e efeito imprevisíveis','Mais estável no relevo · Menos força','Após o teco, segure à esquerda ou à direita'];
let table,seed=3815,mode=0,phase='loading',shots=0,points=0,power=0,baseAngle=0,angle=0,yaw=0,start=0,downX=0,pointer=null,pressAngle=0,shotTime=0,restTime=0,camTime=0,showUntil=0,clearAt=0,acc=0,follow=vec(),origin=vec(),shakeTime=-1e3,notified=false;
const pos=()=>table.b[0].body.translation(),ease=t=>t*t*(3-2*t);
function ui(){
 dirty=true;
 $('score').textContent=points;$('count').textContent=Math.min(5,shots+(phase==='aim'||phase==='charge'||phase==='return'?1:0))+' / 5';
 [...$('pips').children].forEach((p,i)=>p.classList.toggle('used',i<shots));
 $('bar').style.display=phase==='charge'?'block':'none';
 $('hint').textContent=phase==='fly'&&mode===3?'◀  Segure um lado para curvar  ▶':phase==='aim'?homeText:'';
 stylesUI.forEach((b,i)=>{b.disabled=phase!=='aim';b.setAttribute('aria-pressed',String(i===mode))})
}
function show(txt,ms=950){$('message').textContent=txt;clearAt=performance.now()+ms}
function reset(s){
 if(!R.World||phase==='loading'&&!table&&!ready)return;
 cachedView=null;if(table)table.free();table=new Table(field(s));seed=s;buildField(table.f);
 phase='aim';shots=points=power=angle=baseAngle=yaw=acc=0;pointer=null;showUntil=0;dustTime=-1e4;
 follow.copy(pos());origin.copy(follow);$('end').hidden=true;$('seed').textContent=s;show('');ui();rolling(0,0)
}
function fresh(){let x=new Uint32Array(1);crypto.getRandomValues(x);let n=1000+x[0]%9000;reset(n===seed?(n===9999?1000:n+1):n)}
$('new').onclick=$('other').onclick=fresh;$('again').onclick=()=>reset(seed);
stylesUI.forEach((button,i)=>button.onclick=()=>{
 if(phase!=='aim')return;mode=i;ui();$('hint').textContent=tips[i];showUntil=performance.now()+2100
});
const surface=$('view');
function steer(x){table.steer=x<W*.5?-1:1}
surface.onpointerdown=e=>{
 if(pointer!==null||e.button!==0)return;
 if(phase==='fly'&&mode===3){pointer=e.pointerId;surface.setPointerCapture(pointer);steer(e.clientX);return}
 if(phase!=='aim')return;
 audioOn();pointer=e.pointerId;surface.setPointerCapture(pointer);
 phase='charge';power=0;downX=e.clientX;start=performance.now();pressAngle=angle;ui()
};
function updateAim(e){
 const dx=(e.clientX-downX)/Math.min(W,900);
 angle=pressAngle+dx*(.83+Math.abs(dx)*(len(origin.x,origin.z-Z)<1.43?4.7:1.55));
}
surface.onpointermove=e=>{if(pointer!==e.pointerId)return;if(phase==='charge')updateAim(e);else if(phase==='fly')steer(e.clientX)};
function cancel(){
 dirty=true;
 if(phase==='charge'){phase='aim';angle=pressAngle;power=0;ui()}
 if(table)table.steer=0;pointer=null
}
surface.onpointercancel=surface.onlostpointercapture=e=>{if(pointer===e.pointerId)cancel()};
window.addEventListener('blur',cancel);
surface.addEventListener('webglcontextrestored',()=>{dirty=true;cachedView=null});
function loadAt(now){return Math.round(100*clamp((now-start)/1100))/100}
surface.onpointerup=e=>{
 if(pointer!==e.pointerId)return;pointer=null;
 if(phase==='fly'){table.steer=0;return}
 if(phase!=='charge')return;
 let now=performance.now();updateAim(e);power=loadAt(now);phase='fly';shotTime=now;shots++;acc=0;notified=false;
 table.fire(q(angle),power,mode,shots);tap(power);power=0;ui()
};
function resolveHit(h){
 if(h.type==='goal'){
  let bonus=h.combo*100;points+=bonus;$('score').textContent=points;show(h.combo>1?'Combo ×'+h.combo+'  +'+bonus:'+100');
  sound(1050+table.scored*175,.22,.135);return
 }
 impact(h);if(h.a===0||h.b===0)shakeTime=performance.now()
}
function returnToAim(now){
 table.next();origin.copy(pos());
 let best=Infinity,target=0;
 for(let b of table.b.slice(1))if(!b.out){
  let p=b.body.translation(),dx=p.x-origin.x,dz=p.z-origin.z,d=len(dx,dz);
  let cost=d+(d<.31?.25:0)+.21*(1-Math.cos(Math.atan2(dx,-dz)-yaw));
  if(cost<best){best=cost;target=Math.atan2(dx,-dz)}
 }
 baseAngle=angle=yaw+Math.atan2(Math.sin(target-yaw),Math.cos(target-yaw));phase='return';camTime=now;ui()
}
function finish(){
 phase='end';$('end').hidden=false;$('total').textContent=points+' pts';let n=table.b.filter(b=>b.out).length;
 $('summary').textContent=n+' de 6 fora do círculo em '+shots+(shots===1?' teco':' tecos');ui()
}
function play(now,elapsed){
 if(phase==='charge'){
  power=loadAt(now);$('fill').style.transform='scaleX('+power+')';
  $('hint').textContent=power===1?'100% · Solte para o teco':Math.round(power*100)+'% de força'
 }else if(phase==='aim'&&now>showUntil&&showUntil){$('hint').textContent=homeText;showUntil=0}
 if(phase==='fly'){
  acc+=elapsed;
  while(acc>=dt&&table.running){
   table.step();acc-=dt;
   for(let h of table.hits)resolveHit(h);table.hits.length=0;
  }
  let p=pos(),s=table.b[0].speed;
  if(!notified&&s<.075&&table.ticks>8){notified=true;sound(1650,.25,.14,true);dustPuff(p,now)}
  rolling(table.running?s:0,table.f.height(p.x,p.z,table.f.soft));
  if(!table.running){phase='rest';pointer=null;restTime=now;ui()}
 }else if(phase==='rest'&&now-restTime>630){
  if(shots>=5||table.b.slice(1).every(b=>b.out))finish();else returnToAim(now)
 }else if(phase==='return'&&now-camTime>680){phase='aim';yaw=angle;ui()}
 if(now>clearAt&&$('message').textContent)$('message').textContent=''
}
// Reutiliza somente a cor do quadro estático. A mão continua sendo geometria 3D.
const backdrop=new T.Scene(),texOrigin=new T.Vector2(0,0);
const still=mesh(new T.PlaneGeometry(2,2),shader(
 'varying vec2 p;void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}',
 'varying vec2 p;uniform sampler2D frameTex;void main(){gl_FragColor=texture2D(frameTex,p);}',
 {frameTex:{value:null}},{depthTest:false,depthWrite:false}),backdrop);
still.frustumCulled=false;
let cachedView=null,storedFrame;
function paint(aiming,holdStill){
 let key=aiming&&holdStill?[seed,shots,angle,W,H,quality].join('|'):null;
 if(key&&cachedView===key){
  renderer.render(backdrop,cam)
 }else{
  cachedView=null;
  renderer.render(scene,cam);
  if(key){
   let {width,height}=renderer.domElement;
   if(!storedFrame||width!==storedFrame.image.width||height!==storedFrame.image.height){
    if(storedFrame)storedFrame.dispose();
    storedFrame=new T.FramebufferTexture(width,height);
    still.material.uniforms.frameTex.value=storedFrame
   }
   renderer.copyFramebufferToTexture(texOrigin,storedFrame);cachedView=key
  }
 }
 if(fingers[0].visible){
  handAnchor.position.copy(cam.position);handAnchor.quaternion.copy(cam.quaternion);
  renderer.autoClear=false;renderer.clearDepth();renderer.render(handWorld,cam);renderer.autoClear=true
 }
}
function draw(now,elapsed){
 let aiming=phase==='aim'||phase==='charge',returning=phase==='return',p=pos();
 let travel=aiming?0:returning?1-ease(clamp((now-camTime)/680)):ease(clamp((now-shotTime)/410));
 let withdraw=aiming?0:returning?clamp(travel*3):clamp((now-shotTime)/80);
 let desired=aiming?angle-clamp(angle-baseAngle,-.20,.20):angle;
 yaw+=(desired-yaw)*(1-Math.exp(-elapsed*(returning?10:13)));
 let target=vec().copy(p);
 if(!aiming&&!returning){
  let count=0;
  for(let b of table.b.slice(1)){
   if(b.disabled||b.speed<.25)continue;
   target.addScaledVector(b.body.translation(),.46);count+=.46
  }
  target.multiplyScalar(1/(1+count))
 }
 follow.lerp(target,aiming?1:1-Math.exp(-elapsed*(returning?11:16)));
 let s=Math.sin(yaw),c=Math.cos(yaw),near=1-clamp((len(origin.x,origin.z-Z)-.3)/1.5);
 let setback=.818+.51*travel;
 let height=.35+.18*near+travel*.80;
 let shake=.011*Math.exp(-Math.max(0,now-shakeTime)/50)*Math.sin(now*.128);
 cam.position.set(follow.x-s*setback,follow.y+height+shake,follow.z+c*setback);
 let pitch=Math.atan2(height,setback)-Math.atan((H<530?.205:.283)*Math.tan(cam.fov*PI/360))*(1-travel);
 cam.rotation.order='YXZ';cam.rotation.set(-pitch,-yaw,0);sky.position.copy(cam.position);
 for(let b of table.b){
  let i=b.id,o=orbs[i],a=b.body.translation();
  o.position.copy(a);o.quaternion.copy(b.body.rotation());
  o.visible=!b.disabled;
  if(o.visible)shadows[i].set(a.x,a.z,Math.max(0,(a.y-rad-table.f.height(a.x,a.z))*9));
  else shadows[i].set(40,40,0)
 }
 drawDust(now);drawHands(now,withdraw);
 guide.visible=aiming;if(aiming)aimGuide(p,angle);
 paint(aiming,Math.abs(yaw-desired)<.0001&&now-dustTime>540)
}
let last=0,measure=0,frames=0,fps=0,ready=false;
function frame(now){
 const elapsed=Math.min(.10,Math.max(0,(now-last)/1000));last=now;
 play(now,elapsed);frames++;
 const drawFrame=dirty||phase!=='aim'&&phase!=='end'||!$('debug').hidden||Math.abs(yaw-angle)>.001&&phase==='aim'||now-dustTime<550;
 dirty=false;
 if(now-measure>680){
  fps=Math.round(1000*frames/(now-measure));
  if(drawFrame&&fps<47&&quality>.62&&frames>1&&measure){quality=Math.max(.62,quality-.13);resize()}
  frames=0;measure=now
 }
 if(drawFrame||dirty)draw(now,elapsed);
 if(!$('debug').hidden)$('debug').textContent=fps+' FPS\n'+table.b[0].speed.toFixed(2)+' m/s\nSeed '+seed+'\n240 Hz · CCD';
 requestAnimationFrame(frame)
}
document.addEventListener('visibilitychange',()=>{cancel();last=performance.now();if(document.hidden)rolling(0,0)});
R.init().then(()=>{ready=true;reset(seed);$('loading').hidden=true;last=performance.now();requestAnimationFrame(frame)}).catch(fail);
