let f=field(3815),t=new Table(f),r=rng(201),maxerr=0;
t.w.step();
for(let i=0;i<600;i++){
 let x=r()*8-4,z=r()*8-5.5;
 let hit=t.w.castRay(new R.Ray({x,y:2,z},{x:0,y:-1,z:0}),4,true,undefined,undefined,undefined,undefined,c=>t.kinds.get(c.handle)===-1);
 maxerr=Math.max(maxerr,Math.abs(2-hit.timeOfImpact-f.height(x,z)))
}
console.log('height deviation max',maxerr);t.free();
for(let v of [0,1]){let f1=field(3815);f1.h.fill(0);f1.rocks=[];f1.soft.fill(v);let t=new Table(f1,[[0,0]]);t.fire(0,.51,0,1);while(t.running&&t.ticks<1000)t.step();console.log('sand',v,t.b[0].body.translation().z);t.free()}
for(let n of [0,1]){let t=new Table(f,[[0,0]]);let arr=[];for(let i=1;i<=12;i++)arr.push(t.fire(0,1,n,i).theta*180/PI);console.log('style',n,Math.min(...arr),Math.max(...arr));t.free()}
