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

test('partida natural: 5 clientes jogam até o círculo esvaziar', {skip:!base||process.env.TECO_TEST_FULL!=='1',timeout:240000},async()=>{
  await RAPIER.init();
  const tag=crypto.randomUUID().slice(0,5),profiles=Array.from({length:5},(_,i)=>({nick:'J'+tag+i,key:crypto.randomUUID(),shooter:['tradicional','olho','leitosa','carambola','acinho'][i],version:'local-full'}));
  const created=await fetch(base+'/create',{method:'POST',body:JSON.stringify(profiles[0]),headers:{Origin:origin,'Content-Type':'application/json'}});
  assert.equal(created.status,200,await created.clone().text());const code=(await created.json()).code as string;
  const clients:{ws:WebSocket;messages:any[];state?:any}[]=[];
  const send=(i:number,m:object)=>clients[i].ws.send(JSON.stringify(m));
  const all=(fn:(s:any)=>boolean,desc:string)=>until(()=>clients.every(c=>c.state&&fn(c.state))?true:undefined,desc);
  type Shot=Parameters<Match['replay']>[0];
  function simulate(state:ReturnType<Match['save']>,shot:Shot){
    const m=Match.load(state),r=m.replay(shot);while(r.running)r.step();const out=m.settle();return {m,out};
  }
  /** Legal bot: test possible actual shots with the shared deterministic engine, not fake outcomes. */
  function choose(state:ReturnType<Match['save']>):Shot{
    const model=Match.load(state),p=model.who,pos=model.spot();
    const angleTo=(t:{x:number;z:number})=>Math.atan2(t.x-pos.x,pos.z-t.z);
    if(model.phase==='order')return {angle:angleTo(RING)+(p-2)*.025,power:.55+(p%3)*.06};
    const targets=[...model.inRing].sort((a,b)=>Math.hypot(a.x-pos.x,a.z-pos.z)-Math.hypot(b.x-pos.x,b.z-pos.z));
    let best:Shot={angle:angleTo(targets[0]??RING),power:Math.min(.6,model.limit())},score=-Infinity;
    const bases=[...targets.slice(0,3).map(angleTo),angleTo(RING)];
    const offsets=[0,.012,-.012,.027,-.027,.055,-.055,.1,-.1];
    for(const up of [false,true]){
      for(const offset of offsets){
        for(const base of bases){
          for(const power of [.6,.75,.9,1,.45,.25]){
            const firm=model.canFirm&&power>=.9,shot:Shot={angle:base+offset,power:Math.min(power,model.limit(firm)),...(up&&{up:true as const}),...(firm&&{firm:true as const})};
            const {m,out}=simulate(state,shot);
            if(out.taken>0&&m.inRing.length<model.inRing.length)return shot;
            // Prefer avoiding an inside stop, and approaching the nearest remaining target.
            const at=m.rest[p],dist=at?Math.min(...m.inRing.map(t=>Math.hypot(t.x-at.x,t.z-at.z))):400;
            const value=-dist-(out.kind==='inside'?500:0)+20*(out.stolen>0?1:0)+5*out.taken;
            if(value>score){score=value;best=shot;}
          }
        }
      }
    }
    return best;
  }
  try{
    for(let i=0;i<5;i++){
      const ws=new WebSocket(base!.replace(/^http/,'ws')+'/room/'+code,{origin}),c={ws,messages:[]} as typeof clients[number];clients.push(c);
      ws.on('message',raw=>{const m=JSON.parse(raw.toString());c.messages.push(m);if(m.type==='state')c.state=m.state;});
      await new Promise<void>((r,j)=>{ws.on('open',r);ws.on('error',j);});send(i,{type:'hello',...profiles[i]});
      await until(()=>c.state,'hello');
    }
    await all(s=>s.players.length===5,'cinco');
    for(let i=0;i<5;i++)send(i,{type:'ready',ready:true});
    await all(s=>s.players.every((p:any)=>p.ready),'prontos');
    send(0,{type:'start'});await all(s=>s.phase==='play','começou');
    const initial=clients[0].state;
    let settled=new Match(initial.seed,initial.stake,RING,5,AID,initial.players.map((p:any)=>p.shooter),true).save(),count=0;
    while(settled.phase!=='end'&&count<100){
      const seq=clients[0].state.seq,p=settled.who,shot=choose(settled);
      for(const c of clients)c.messages=[];
      send(p,{type:'shot',seq,shot});
      await Promise.all(clients.map(c=>until(()=>c.messages.find(m=>m.type==='shot'&&m.seq===seq),'teco '+seq)));
      const models=clients.map(()=>simulate(settled,shot).m);
      const summaries=models.map(m=>m.summary());assert.equal(new Set(summaries).size,1,'mesmo resumo em cinco clientes');
      for(let i=0;i<5;i++)send(i,{type:'snapshot',seq,snapshot:models[i].save(),summary:summaries[i]});
      await Promise.all(clients.map(c=>until(()=>c.messages.find(m=>m.type==='snapshot'&&m.seq===seq),'retrato '+seq)));
      for(let i=0;i<5;i++)send(i,{type:'seen',seq});
      settled=models[0].save();count++;await all(s=>s.seq===seq+1,'abriu nova seq');
      if(count%5===0||settled.phase==='end')console.log({tecos:count,restantes:settled.marbles.filter(m=>m.place==='ring').length});
      // Respects the room's per-connection limits, rather than weakening them for testing.
      await delay(500);
    }
    assert.equal(settled.phase,'end','o jogo terminou naturalmente');
    assert.equal(settled.marbles.filter(m=>m.place==='ring').length,0);
    await all(s=>s.phase==='end','acerto');
    const result=clients[0].state;
    for(const c of clients)assert.deepEqual(c.state.snapshot,settled);
    assert.equal(result.players.reduce((a:number,p:any)=>a+p.bag,0),25);
    const m=Match.load(settled);
    for(let p=0;p<5;p++){assert.equal(result.players[p].bag,5+m.gain(p));assert.equal(result.players[p].wins,p===m.winner?1:0);}
    console.log({naturais:count,saquinhos:result.players.map((p:any)=>p.bag),resumo:m.summary()});
  }finally{for(const c of clients)c.ws.terminate();}
});

test('SQLite da sala e da portaria sobrevivem a reiniciar Wrangler', {skip:process.env.TECO_TEST_RESTART!=='1',timeout:60000},async()=>{
  await RAPIER.init();
  const {spawn}=await import('node:child_process'),{mkdtemp,rm}=await import('node:fs/promises'),{tmpdir}=await import('node:os'),{join}=await import('node:path');
  const directory=await mkdtemp(join(tmpdir(),'teco-restart-')),port=18000+crypto.getRandomValues(new Uint16Array(1))[0]%10000;
  const url='http://127.0.0.1:'+port;
  let worker:ReturnType<typeof spawn>|undefined;
  async function start(){
    worker=spawn(process.execPath,['node_modules/wrangler/bin/wrangler.js','dev','--local','--ip','127.0.0.1','--port',String(port),'--persist-to',directory,'--var','ORIGENS:http://localhost,http://127.0.0.1'],{env:{...process.env,WRANGLER_SEND_METRICS:'false'},stdio:['ignore','pipe','pipe']});
    let output='';worker.stdout?.on('data',c=>{output+=String(c);});worker.stderr?.on('data',c=>{output+=String(c);});
    const end=Date.now()+18000;
    while(Date.now()<end){try{const r=await fetch(url+'/saude');if(r.ok){assert.equal((await r.json()).ok,true);return;}}catch{/* aguarde */}if(worker.exitCode!==null)throw Error('Wrangler encerrou: '+output.slice(-2000));await delay(200);}
    throw Error('Wrangler não ficou pronto: '+output.slice(-2000));
  }
  async function stop(){
    const child=worker;if(!child)return;worker=undefined;
    if(child.exitCode===null)await new Promise<void>(r=>{const timer=setTimeout(()=>child.kill('SIGKILL'),5000);child.once('exit',()=>{clearTimeout(timer);r();});child.kill('SIGTERM');});
    for(let i=0;i<20;i++){try{await fetch(url+'/saude');}catch{return;}await delay(100);}
    throw Error('Porta local ainda aberta após parar o Wrangler');
  }
  const tag=crypto.randomUUID().slice(0,5),profiles=Array.from({length:2},(_,i)=>({nick:'P'+tag+i,key:crypto.randomUUID(),shooter:'tradicional',version:'local-persist'}));
  const clients:{ws:WebSocket;state?:any;me?:string;messages:any[]}[]=[];
  const send=(i:number,m:object)=>clients[i].ws.send(JSON.stringify(m));
  let code='';
  async function enter(i:number){
    const ws=new WebSocket(url.replace(/^http/,'ws')+'/room/'+code,{origin}),c={ws,messages:[]} as typeof clients[number];clients[i]=c;
    ws.on('message',raw=>{const m=JSON.parse(raw.toString());c.messages.push(m);if(m.type==='state'){c.state=m.state;c.me=m.me;}});
    await new Promise<void>((r,j)=>{ws.on('open',r);ws.on('error',j);});send(i,{type:'hello',...profiles[i]});
    await until(()=>c.me,'hello');
  }
  const all=(fn:(s:any)=>boolean,desc:string)=>until(()=>clients.every(c=>c.state&&fn(c.state))?true:undefined,desc);
  try{
    await start();
    const created=await fetch(url+'/create',{method:'POST',body:JSON.stringify(profiles[0]),headers:{Origin:origin,'Content-Type':'application/json'}});
    assert.equal(created.status,200);code=(await created.json()).code;
    await enter(0);await enter(1);const ids=clients.map(c=>c.me);
    send(0,{type:'chat',text:'antes de reiniciar'});await all(s=>s.chat.length===1,'chat');
    for(let i=0;i<2;i++)send(i,{type:'ready',ready:true});await all(s=>s.players.every((p:any)=>p.ready),'pronto');
    send(0,{type:'start'});await all(s=>s.phase==='play','começo');
    const initial=clients[0].state,shot={angle:0,power:.5};
    send(0,{type:'shot',seq:0,shot});await Promise.all(clients.map(c=>until(()=>c.messages.find(m=>m.type==='shot'),'teco')));
    const model=new Match(initial.seed,initial.stake,RING,2,AID,initial.players.map((p:any)=>p.shooter),true),r=model.replay(shot);while(r.running)r.step();model.settle();
    for(let i=0;i<2;i++)send(i,{type:'snapshot',seq:0,snapshot:model.save(),summary:model.summary()});
    await Promise.all(clients.map(c=>until(()=>c.messages.find(m=>m.type==='snapshot'),'retrato')));
    for(let i=0;i<2;i++)send(i,{type:'seen',seq:0});await all(s=>s.seq===1,'nova vez');
    const deadline=clients[0].state.deadline;
    for(const c of clients)c.ws.terminate();await delay(200);await stop();await start();
    await enter(0);await enter(1);
    assert.deepEqual(clients.map(c=>c.me),ids);
    for(const c of clients){assert.equal(c.state.seq,1);assert.equal(c.state.turn,1);assert.equal(c.state.deadline,deadline);assert.equal(c.state.chat[0].text,'antes de reiniciar');assert.deepEqual(c.state.snapshot,model.save());}
    for(const p of profiles){
      const res=await fetch(url+'/profile',{method:'POST',body:JSON.stringify(p),headers:{Origin:origin,'Content-Type':'application/json'}});
      assert.equal((await res.json()).profile.marbles,5);
    }
    const bad=await fetch(url+'/profile',{method:'POST',body:JSON.stringify({nick:profiles[0].nick,key:crypto.randomUUID()}),headers:{Origin:origin,'Content-Type':'application/json'}});
    assert.equal((await bad.json()).ok,false);
  }finally{
    for(const c of clients)c.ws.terminate();
    await stop();await rm(directory,{recursive:true,force:true});
  }
});

test('sala que não existe avisa e fecha; quem criou volta ao comando depois de cair', {skip:!base},async()=>{
  const open=async(code:string)=>{const messages:any[]=[],ws=new WebSocket(base!.replace(/^http/,'ws')+'/room/'+code,{origin});ws.on('message',r=>messages.push(JSON.parse(r.toString())));await new Promise<void>((r,j)=>{ws.on('open',r);ws.on('error',j);});return {ws,messages};};
  const none=await open('ZZZZZZZZ');assert.equal((await until(()=>none.messages[0],'aviso')).code,'missing');await until(()=>none.ws.readyState===WebSocket.CLOSED?true:undefined,'fechou');
  const tag=crypto.randomUUID().slice(0,5),people=[0,1].map(i=>({nick:'V'+tag+i,key:crypto.randomUUID(),shooter:'tradicional',version:'local-volta'}));
  const code=(await (await fetch(base+'/create',{method:'POST',body:JSON.stringify(people[0]),headers:{Origin:origin,'Content-Type':'application/json'}})).json()).code as string;
  const enter=async(i:number)=>{const c=await open(code);c.ws.send(JSON.stringify({type:'hello',...people[i]}));await until(()=>c.messages.find(m=>m.type==='state'),'entrou');return c;};
  const last=(c:{messages:any[]})=>c.messages.filter(m=>m.type==='state').at(-1), owner=(c:{messages:any[]})=>{const s=last(c)?.state;return s?.players.find((p:any)=>p.id===s.owner)?.nick;};
  const first=await enter(0),second=await enter(1);await until(()=>owner(second)===people[0].nick?true:undefined,'dono inicial');
  first.ws.terminate();await until(()=>owner(second)===people[1].nick?true:undefined,'passou o comando');
  const back=await enter(0);await until(()=>owner(second)===people[0].nick&&owner(back)===people[0].nick?true:undefined,'voltou ao comando');
  back.ws.terminate();second.ws.terminate();
});
