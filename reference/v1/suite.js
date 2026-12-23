function sim(t,a,m=0,n=1,steer=0,power=1){
 let spec=t.fire(a,power,m,n),x2=0,minGap=10,trace=[],minBall=10,minRock=10,maxImpact=0,end;
 while(t.running&&t.ticks<2600){
  if(t.ticks>20)t.steer=steer;
  t.step();let b=t.b[0],p=b.body.translation();
  if(p.z>-2)x2=p.x;
  if(t.ticks%24===0)trace.push([p.x,p.y,p.z]);
  for(let other of t.b){
   let u=other.body.translation();if(!Number.isFinite(u.x+u.y+u.z))throw Error('NaN');
   minGap=Math.min(minGap,u.y-t.f.height(u.x,u.z)-rad);
   if(other.id){minBall=Math.min(minBall,Math.sqrt(sq(u.x-p.x)+sq(u.y-p.y)+sq(u.z-p.z))-2*rad);maxImpact=Math.max(maxImpact,other.speed)}
  }
  for(let r of t.f.rocks)minRock=Math.min(minRock,Math.sqrt(sq(r.x-p.x)+sq(r.y-p.y)+sq(r.z-p.z))-r.r-rad)
 }
 if(t.running)throw Error('timeout '+t.f.seed+' '+m+' '+n);
 let p=t.b[0].body.translation();
 return {x:q(p.x),z:q(p.z),x2:q(x2),minGap,minBall,minRock,maxImpact,spec,trace,hits:t.hits.map(h=>h.type),score:t.scored}
}
function shot(f,a=0,m=0,n=1,steer=0,positions=[[0,0]]){let t=new Table(f,positions);let r=sim(t,a,m,n,steer);t.free();return r}
let f=field(3815),flat=field(3815);flat.h.fill(0);flat.rocks=[];flat.soft.fill(0);
for(let [type,v] of Object.entries({flat:shot(flat),classic:shot(f),firm:shot(f,0,2),left:shot(f,0,3,1,-1),right:shot(f,0,3,1,1),normal:shot(f,0,0,1,0,layout)}))console.log(type,{...v,trace:undefined});
let a=Math.atan2(.43,1.19);
for(let f1 of [f,{...f,rocks:[]}]) {let v=shot(f1,a);console.log('rock on/off',v.x,v.z,v.hits,v.minRock)}
let rep=shot(field(3815),0,1,2,0,layout);
console.log('replay',JSON.stringify(rep)===JSON.stringify(shot(field(3815),0,1,2,0,layout)));
let specs=[],gap=0,ball=0,rock=0,ng=0,nr=0,hitSpeed=0;
for(let i=0;i<40;i++){
 let ff=field(3815+i),s=shot(ff,0,1,i+1,0,layout);specs.push(s.spec);gap=Math.min(gap,s.minGap);
 flat.seed=3815+i;let aim=-s.spec.theta,dist=.51+i*.019;
 let g=shot(flat,aim,1,i+1,0,[[0,0],[0,-dist]]);
 let r=shot({...flat,rocks:[{x:0,y:0,z:-dist,r:.048}]},aim,1,i+1);
 if(g.hits.includes('glass')&&g.maxImpact>1)ng++;
 if(r.hits.includes('rock'))nr++;
 gap=Math.min(gap,g.minGap,r.minGap);ball=Math.min(ball,g.minBall);rock=Math.min(rock,r.minRock);hitSpeed+=g.maxImpact;
}
console.log('Max',gap,ball,rock,ng,nr,hitSpeed/40,'angles',Math.min(...specs.map(s=>s.theta))*180/PI,Math.max(...specs.map(s=>s.theta))*180/PI);
for(let n=0;n<8;n++){
 let t=new Table(field(3815+n)),scores=[];
 for(let i=0;i<5;i++){
  let p=t.b[0].body.translation(),b=t.b.find(k=>k.id&&!k.out);if(!b)break;let u=b.body.translation();
  let v=sim(t,Math.atan2(u.x-p.x,p.z-u.z),n%4,i+1,0,.91);scores.push(v.score);t.next()
 }
 console.log('round',n,scores);t.free()
}
