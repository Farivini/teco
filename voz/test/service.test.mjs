import test from "node:test";
import assert from "node:assert/strict";
import {Room} from "../src/room.mjs";
import {Budget,CAP,meses} from "../src/budget.mjs";
import {RTK,TTL} from "../src/rtk.mjs";

class Storage {
  map=new Map(); alarm=null; writes=0; queue=Promise.resolve();
  async get(k){return structuredClone(this.map.get(k));}
  async list({prefix=""}={}){return structuredClone(new Map([...this.map].filter(([k])=>k.startsWith(prefix))));}
  async put(k,v){this.writes++;this.map.set(k,structuredClone(v));}
  async delete(k){this.writes++;this.map.delete(k);}
  async deleteAll(){this.writes++;this.map.clear();}
  async setAlarm(at){this.writes++;this.alarm=at;}
  async deleteAlarm(){this.writes++;this.alarm=null;}
  transaction(fn){const p=this.queue.then(()=>fn(this));this.queue=p.catch(()=>{});return p;}
}
class Provider {
  meetings=new Map(); calls=[]; closed=[]; counter=0;
  async createMeeting(title){const id="meeting-"+(++this.counter);this.meetings.set(id,{title,active:true,participants:new Map()});this.calls.push("create");return id;}
  async findMeeting(title){return [...this.meetings].filter(([_,m])=>m.title===title&&m.active).map(([id])=>id);}
  async add(meeting,lugar,custom,expires){const id="p-"+(++this.counter);this.meetings.get(meeting).participants.set(id,{custom,lugar,expires});return{id,token:"token-"+id};}
  async findParticipant(meeting,custom){return [...this.meetings.get(meeting).participants].filter(([_,p])=>p.custom===custom).map(([id])=>id);}
  async remove(meeting,id){this.meetings.get(meeting).participants.delete(id);this.calls.push("remove");}
  async close(meeting){this.meetings.get(meeting).active=false;this.closed.push(meeting);}
}
const uuid=i=>"00000000-0000-4000-8000-"+String(i).padStart(12,"0");
function setup(cap=CAP,time=Date.UTC(2026,11,27)){
  let now=time;const storage=new Storage(),bs=new Storage(),provider=new Provider(),budget=new Budget(bs,cap,()=>now);
  const make=(s=storage)=>new Room(s,provider,budget,()=>now);
  return {storage,bs,provider,budget,room:make(),make,advance:ms=>{now+=ms;},at:()=>now};
}
test("cinco concorrentes, sexta recusada e uma reunião",async()=>{
  const x=setup();const result=await Promise.all(Array.from({length:5},(_,i)=>x.room.entrar({membro:uuid(i),lugar:i+1})));
  assert.ok(result.every(x=>x.ok));assert.deepEqual(await x.room.entrar({membro:uuid(6),lugar:5}),{ok:false,motivo:"cheia"});
  assert.equal(x.provider.calls.filter(x=>x==="create").length,1);
  assert.equal(x.provider.meetings.size,1);
});
test("reconexão remove participante antigo, emite novo token",async()=>{
  const x=setup(),arg={membro:uuid(1),lugar:1};
  const a=await x.room.entrar(arg);const b=await x.room.entrar(arg);
  assert.ok(a.ok&&b.ok);assert.notEqual(a.token,b.token);assert.equal(x.provider.calls.filter(x=>x==="remove").length,1);
  assert.equal([...x.provider.meetings.values()][0].participants.size,1);
});
test("saída inventada não grava nada; última saída desativa reunião e apaga estado",async()=>{
  const x=setup();await x.room.entrar({membro:uuid(1),lugar:1});const before=x.storage.writes;
  await x.room.sair({membro:uuid(9)});assert.equal(x.storage.writes,before);
  x.advance(60_000);await x.room.sair({membro:uuid(1)});assert.equal(x.provider.closed.length,1);
  assert.equal(x.storage.map.size,0);assert.equal(x.storage.alarm,null);
  assert.equal((await x.bs.get("used"))["2026-12"],60_000);
});
test("alarme após reinício remove token expirado e fecha reunião",async()=>{
  const x=setup();const a=await x.room.entrar({membro:uuid(1),lugar:1});assert.equal(a.expira,x.at()+TTL);
  x.advance(TTL);await x.make().alarm();assert.equal(x.provider.closed.length,1);assert.equal(x.storage.map.size,0);
});
test("API fora do ar não libera voz; remoção falha retém lugar e reserva com retry",async()=>{
  const x=setup();x.provider.add=async()=>{throw Error("sensível");};
  const r=await x.room.entrar({membro:uuid(1),lugar:1});assert.deepEqual(r,{ok:false,motivo:"fora"});assert.equal(x.provider.closed.length,1);
  const y=setup();await y.room.entrar({membro:uuid(1),lugar:1});const remove=y.provider.remove.bind(y.provider);
  y.provider.remove=async()=>{throw Error("fora");};await y.room.sair({membro:uuid(1)});
  assert.equal((await y.storage.get("data")).slots.length,1);assert.equal((await y.bs.get("used"))["2026-12"],TTL);
  assert.ok((await y.make(new Storage()).entrar({membro:uuid(2),lugar:1})).ok);
  y.provider.remove=remove;y.advance(30001);await y.room.alarm();assert.equal(y.provider.closed.length,1);
  assert.ok((await y.make(new Storage()).entrar({membro:uuid(3),lugar:1})).ok);
});
test("falha de remoção na sala A só bloqueia B após vencer reserva; reconciliação libera",async()=>{
  const x=setup(),b=x.make(new Storage()),aMember={membro:uuid(1),lugar:1},bMember={membro:uuid(2),lugar:1};
  const a=await x.room.entrar(aMember);assert.ok(a.ok);
  const aMeeting=[...x.provider.meetings.keys()][0],remove=x.provider.remove.bind(x.provider);
  let fail=true;
  x.provider.remove=async(meeting,id)=>{if(fail&&meeting===aMeeting)throw Error("fora");return remove(meeting,id);};
  await x.room.sair(aMember);
  assert.equal((await x.bs.get("used"))["2026-12"],TTL);
  x.advance(TTL-1);
  assert.ok((await b.entrar(bMember)).ok,"B deve entrar enquanto a reserva de A ainda vigora");
  await b.sair(bMember);
  x.advance(1);
  assert.deepEqual(await b.entrar(bMember),{ok:false,motivo:"fora"});
  await x.room.alarm();
  assert.deepEqual(await b.entrar(bMember),{ok:false,motivo:"fora"});
  assert.equal(x.provider.meetings.get(aMeeting).participants.size,1);
  fail=false;x.advance(30001);await x.room.alarm();
  assert.equal(x.provider.meetings.get(aMeeting).participants.size,0);
  assert.ok((await b.entrar(bMember)).ok,"B deve voltar a entrar após remoção confirmada");
});
test("chamada lenta de um membro não prende outro, timeout RTK",async()=>{
  const x=setup();let release,started;const ready=new Promise(r=>started=r);
  const orig=x.provider.add.bind(x.provider);
  x.provider.add=async(...a)=>{if(a[1]===2){started();await new Promise(r=>release=r);}return orig(...a);};
  await x.room.entrar({membro:uuid(1),lugar:1});
  const slow=x.room.entrar({membro:uuid(2),lugar:2});await ready;
  assert.ok((await x.room.entrar({membro:uuid(3),lugar:3})).ok);
  release();assert.ok((await slow).ok);
  const api=new RTK({RTK_ACCOUNT_ID:"a",RTK_APP_ID:"b",RTK_API_TOKEN:"dummy"},()=>new Promise(()=>{}),20);
  await assert.rejects(api.api("/meetings"),/timeout/);
});
test("encerrar enquanto POST pendente não devolve token",async()=>{
  const x=setup();let release,started;const ready=new Promise(r=>started=r);
  const orig=x.provider.add.bind(x.provider);
  x.provider.add=async(...a)=>{started();await new Promise(r=>release=r);return orig(...a);};
  const join=x.room.entrar({membro:uuid(1),lugar:1});await ready;
  await x.room.encerrar();release();
  assert.deepEqual(await join,{ok:false,motivo:"fora"});assert.equal(x.provider.closed.length,1);
});
test("teto global e virada UTC: reserva fracionada e estorno só depois de sair",async()=>{
  const x=setup(TTL,Date.UTC(2026,11,31,23,30));
  assert.ok((await x.room.entrar({membro:uuid(1),lugar:1})).ok);
  assert.deepEqual(await x.bs.get("used"),{"2026-12":TTL/2,"2027-01":TTL/2});
  const other=x.make(new Storage());
  assert.ok((await other.entrar({membro:uuid(2),lugar:1})).ok);
  assert.deepEqual(await x.make(new Storage()).entrar({membro:uuid(3),lugar:1}),{ok:false,motivo:"teto"});
  await other.sair({membro:uuid(2)});
  x.advance(TTL);await x.room.alarm();
  x.advance(TTL);
  assert.equal(await x.budget.reserve("next",x.at(),x.at()+TTL/2),"ok");
  assert.equal(await x.budget.reserve("overflow",x.at(),x.at()+1),"teto");
  assert.deepEqual(meses(Date.UTC(2026,11,31,23,59),Date.UTC(2027,0,1,0,1)),{"2026-12":60000,"2027-01":60000});
});
test("teto real de 9000 minutos, simultaneidade do orçamento",async()=>{
  const x=setup();const now=x.at();
  const reservations=await Promise.all(Array.from({length:151},(_,i)=>x.budget.reserve("r"+i,now,now+TTL)));
  assert.equal(reservations.filter(r=>r==="ok").length,150);
  assert.equal(reservations.filter(r=>r==="teto").length,1);
  assert.equal((await x.bs.get("used"))["2026-12"],CAP);
});
test("logs não recebem segredo, token, membro, nick ou código",async()=>{
  const x=setup(),lines=[],log=console.log;console.log=s=>lines.push(s);
  try{await x.room.entrar({membro:uuid(1),lugar:1,nick:"NICK_PRIVADO",pin:"SEGREDO"});await x.room.sair({membro:uuid(1)});}
  finally{console.log=log;}
  assert.ok(lines.length);assert.ok(lines.every(s=>/^\{"evento":"voz_[a-z_]+"\}$/.test(s)));
  assert.ok(!lines.join().includes(uuid(1)));
});
