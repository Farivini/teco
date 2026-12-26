import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import { Match, AID } from '../../src/street/match.ts';
import { RING } from '../../src/street/field.ts';

const base=process.env.TECO_TEST_SERVER, origin='http://localhost:4173';
const delay=(ms:number)=>new Promise(r=>setTimeout(r,ms));
async function until<T>(fn:()=>T|undefined,desc:string){const stop=Date.now()+12000;while(Date.now()<stop){const v=fn();if(v!==undefined)return v;await delay(25);}throw Error('Timeout: '+desc);}
test('sala local: 5 clientes, chat texto, sequência e consenso, reconexão', {skip:!base},async()=>{
  await RAPIER.init();
  const tag=crypto.randomUUID().slice(0,5),players=Array.from({length:6},(_,i)=>({nick:'T'+tag+i,key:crypto.randomUUID(),shooter:'tradicional',version:'local-1'}));
  const created=await fetch(base+'/create',{method:'POST',body:JSON.stringify(players[0]),headers:{Origin:origin,'Content-Type':'application/json'}});
  assert.equal(created.status,200,await created.clone().text());const code=(await created.json()).code as string;
  const clients:{ws:WebSocket;messages:any[];state?:any;me?:string}[]=[];
  const enter=async(i:number)=>{
    const ws=new WebSocket(base!.replace(/^http/,'ws')+'/room/'+code,{origin});const client={ws,messages:[],state:undefined,me:undefined} as typeof clients[number];
    ws.on('message',raw=>{const m=JSON.parse(raw.toString());client.messages.push(m);if(m.type==='state'){client.state=m.state;client.me=m.me;}});
    await new Promise<void>((r,j)=>{ws.on('open',r);ws.on('error',j);});ws.send(JSON.stringify({type:'hello',...players[i]}));
    await until(()=>client.me,'hello');clients[i]=client;
  };
  const send=(i:number,msg:object)=>clients[i].ws.send(JSON.stringify(msg));
  const states=(fn:(s:any)=>boolean)=>until(()=>clients.every(c=>c.state&&fn(c.state))?true:undefined,'states');
  try{
    for(let i=0;i<5;i++)await enter(i);
    await states(s=>s.players.length===5);
    send(0,{type:'chat',text:'<b>teste</b>'});await states(s=>s.chat.some((c:any)=>c.text==='<b>teste</b>'));
    for(let i=0;i<5;i++)send(i,{type:'ready',ready:true});
    await states(s=>s.players.every((p:any)=>p.ready));
    send(0,{type:'start'});await states(s=>s.phase==='play'&&s.seq===0);
    const s=clients[0].state, matches=clients.map(()=>new Match(s.seed,s.stake,RING,5,AID,s.players.map((p:any)=>p.shooter),true));
    send(1,{type:'shot',seq:0,shot:{angle:0,power:.5}});await until(()=>clients[1].messages.find(m=>m.type==='error'),'wrong turn');
    send(0,{type:'shot',seq:0,shot:{angle:0,power:.5}});
    await Promise.all(clients.map(c=>until(()=>c.messages.find(m=>m.type==='shot'&&m.seq===0),'shot broadcast')));
    for(let i=0;i<5;i++){const m=matches[i],r=m.replay({angle:0,power:.5});while(r.running)r.step();m.settle();send(i,{type:'snapshot',seq:0,snapshot:m.save(),summary:m.summary()});}
    assert.equal(new Set(matches.map(m=>m.summary())).size,1);
    await Promise.all(clients.map(c=>until(()=>c.messages.find(m=>m.type==='snapshot'&&m.seq===0),'settled')));
    for(let i=0;i<5;i++)send(i,{type:'seen',seq:0});
    await states(s=>s.seq===1&&s.turn===1&&Number.isFinite(s.deadline));
    const old=clients[1],id=old.me;old.ws.close();await delay(150);await enter(1);
    assert.equal(clients[1].me,id);assert.equal(clients[1].state.seq,1);assert.deepEqual(clients[1].state.snapshot,matches[1].save());
    // Late attendee observes only; a departed shooter is recovered by the other four.
    await enter(5);assert.equal(clients[5].state.players.length,5);assert.equal(clients[5].state.spectators.length,1);
    clients[5].ws.terminate();clients.pop();await delay(200);
    const settled=matches[0].save(), seq=clients[0].state.seq;
    const shot={angle:.1,power:.6};
    send(1,{type:'shot',seq,shot});
    await Promise.all(clients.map(c=>until(()=>c.messages.find(m=>m.type==='shot'&&m.seq===seq),'second shot')));
    // Repeated sequence is rejected while the shot is in flight.
    send(1,{type:'shot',seq,shot});await until(()=>clients[1].messages.find(m=>m.type==='error'),'stale repeated shot');
    clients[1].ws.terminate();await delay(200);
    const q=Match.load(settled),r=q.replay(shot);while(r.running)r.step();q.settle();
    for(const i of [0,2,3,4])send(i,{type:'snapshot',seq,snapshot:q.save(),summary:q.summary()});
    await Promise.all([0,2,3,4].map(i=>until(()=>clients[i].messages.find(m=>m.type==='snapshot'&&m.seq===seq),'fallback snapshot')));
    for(const i of [0,2,3,4])send(i,{type:'seen',seq});
    await enter(1);send(1,{type:'seen',seq});await states(s=>s.seq===2);
    assert.deepEqual(clients[1].state.snapshot,q.save());
    // Explicit departures settle server-side once only. No claim that this is a normal finish.
    let state=q.save();const remaining=[0,1,2,3,4];
    for(const player of [4,3,2,1]){
      const factSeq=clients[0].state.seq;send(player,{type:'leave'});remaining.splice(remaining.indexOf(player),1);
      await Promise.all(remaining.map(i=>until(()=>clients[i].messages.find(m=>m.type==='fact'&&m.seq===factSeq),'leave fact')));
      const next=Match.load(state);next.leave(player);state=next.save();
      for(const i of remaining)send(i,{type:'snapshot',seq:factSeq,snapshot:state,summary:next.summary()});
      await Promise.all(remaining.map(i=>until(()=>clients[i].messages.find(m=>m.type==='snapshot'&&m.seq===factSeq),'leave snapshot')));
      for(const i of remaining)send(i,{type:'seen',seq:factSeq});
      await until(()=>clients[0].state.seq===factSeq+1?true:undefined,'next state');await delay(250);
    }
    assert.equal(state.phase,'end');assert.equal(clients[0].state.phase,'end');assert.equal(clients[0].state.players.reduce((a:number,p:any)=>a+p.bag,0),25);
    assert.equal(clients[0].state.players[0].wins,1);
    send(0,{type:'again'});await until(()=>clients[0].state.phase==='lobby'?true:undefined,'rematch');

  }finally{for(const c of clients)c?.ws.terminate();}
});

test('alarme real: vez expira uma única vez após 60 s, retrato e nova vez', {skip:!base||process.env.TECO_TEST_TIMEOUT!=='1',timeout:85000},async()=>{
  await RAPIER.init();
  const health=await fetch(base+'/saude');assert.equal(health.status,200);assert.equal((await health.json()).ok,true);
  const tag=crypto.randomUUID().slice(0,5),profiles=Array.from({length:2},(_,i)=>({nick:'A'+tag+i,key:crypto.randomUUID(),shooter:'tradicional',version:'local-timeout'}));
  const created=await fetch(base+'/create',{method:'POST',body:JSON.stringify(profiles[0]),headers:{Origin:origin,'Content-Type':'application/json'}});
  assert.equal(created.status,200,await created.clone().text());const code=(await created.json()).code as string;
  const clients:{ws:WebSocket;messages:any[];state?:any}[]=[];
  const send=(i:number,m:object)=>clients[i].ws.send(JSON.stringify(m));
  try{
    for(let i=0;i<2;i++){
      const ws=new WebSocket(base!.replace(/^http/,'ws')+'/room/'+code,{origin}),c={ws,messages:[]} as typeof clients[number];
      clients.push(c);
      ws.on('message',raw=>{const m=JSON.parse(raw.toString());c.messages.push(m);if(m.type==='state')c.state=m.state;});
      await new Promise<void>((r,j)=>{ws.on('open',r);ws.on('error',j);});send(i,{type:'hello',...profiles[i]});
      await until(()=>c.state,'hello');
    }
    for(let i=0;i<2;i++)send(i,{type:'ready',ready:true});
    await until(()=>clients.every(c=>c.state.players.every((p:any)=>p.ready))?true:undefined,'pronto');
    send(0,{type:'start'});await until(()=>clients.every(c=>c.state.phase==='play')?true:undefined,'começou');
    const initial=clients[0].state,start=initial.serverNow,deadline=initial.deadline;
    assert.ok(deadline-start>59000&&deadline-start<=60000);
    const received=await Promise.all(clients.map(c=>new Promise<{fact:any,received:number}>((resolve,reject)=>{
      const listener=(raw:Buffer)=>{const m=JSON.parse(raw.toString());if(m.type==='fact'){clearTimeout(timer);c.ws.off('message',listener);resolve({fact:m,received:Date.now()});}};
      const timer=setTimeout(()=>{c.ws.off('message',listener);reject(Error('Alarme não chegou.'));},70000);
      c.ws.on('message',listener);
    })));
    for(const a of received){assert.deepEqual(a.fact,{type:'fact',fact:{event:'timeout',player:0},seq:0});assert.ok(a.received>=deadline-100,'não pode expirar antes do prazo');}
    // Os dois calculam o mesmo fato, sem teco. Aguardando a confirmação visual, a vez ainda não se abriu.
    const models=clients.map(()=>new Match(initial.seed,initial.stake,RING,2,AID,initial.players.map((p:any)=>p.shooter),true));
    for(let i=0;i<2;i++){models[i].timeout();send(i,{type:'snapshot',seq:0,snapshot:models[i].save(),summary:models[i].summary()});}
    assert.equal(models[0].summary(),models[1].summary());
    await Promise.all(clients.map(c=>until(()=>c.messages.find(m=>m.type==='snapshot'&&m.seq===0),'retrato aceito')));
    assert.ok(clients.every(c=>c.state.seq===0));
    send(0,{type:'seen',seq:0});await delay(300);assert.ok(clients.every(c=>c.state.seq===0));
    send(1,{type:'seen',seq:0});await until(()=>clients.every(c=>c.state.seq===1&&c.state.turn===1)?true:undefined,'nova vez');
    for(const c of clients){
      assert.equal(c.messages.filter(m=>m.type==='fact'&&m.seq===0).length,1);
      assert.deepEqual(c.state.snapshot,models[0].save());
      assert.ok(c.state.deadline-c.state.serverNow>59000&&c.state.deadline-c.state.serverNow<=60000);
    }
  }finally{for(const c of clients)c.ws.terminate();}
});
