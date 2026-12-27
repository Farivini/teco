import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.ts';
import { tipo } from '../src/registro.ts';
import { Sala } from '../src/sala.ts';
const site='https://teco.fariv.com.br', body=(v:unknown)=>({method:'POST',body:JSON.stringify(v),headers:{Origin:site,'CF-Connecting-IP':'203.0.113.77'}});
test('registro: erro sai sem nick, chave, código nem endereço',async t=>{
  const lines:string[]=[],old=console.log;console.log=(...a)=>{lines.push(a.join(' '));};t.after(()=>{console.log=old;});
  const broken={getByName:()=>({fetch:async()=>{throw new Error('SQLITE_CONSTRAINT perto de Zububafu segredo-secreto');}})};
  const r=await worker.fetch!(new Request('https://x/profile',body({nick:'Zububafu',key:'segredo-secreto-1234'})) as any,{PORTARIA:broken,SALA:broken,ORIGENS:site} as any,{} as any);
  assert.equal(r.status,400);assert.equal(lines.length,1);assert.deepEqual(JSON.parse(lines[0]),{evento:'erro-entrada',rota:'/profile',tipo:'ErrorSQLITE_CONSTRAINT'});
  assert.equal(tipo('texto'),'desconhecido');
});
test('freio segura antes da Portaria; clientId mandado pela pessoa não vale',async()=>{
  let calls=0,seen:any[]=[];const gate={getByName:()=>({fetch:async(r:Request)=>{calls++;seen.push(await r.json());return Response.json({ok:true});}})},env=(success:boolean)=>({PORTARIA:gate,SALA:gate,ORIGENS:site,FREIO:{limit:async()=>({success})}}) as any;
  assert.equal((await worker.fetch!(new Request('https://x/profile',body({nick:'a',key:'b'})) as any,env(false),{} as any)).status,429);assert.equal(calls,0);
  assert.equal((await worker.fetch!(new Request('https://x/qualquer',body({})) as any,env(true),{} as any)).status,404);assert.equal(calls,0);
  await worker.fetch!(new Request('https://x/profile',body({nick:'a',key:'b',clientId:'f'.repeat(64)})) as any,env(true),{} as any);assert.notEqual(seen[1].clientId,'f'.repeat(64));assert.match(seen[1].clientId,/^[0-9a-f]{64}$/);
});
test('código de sala inventado não grava nada',()=>{
  const said:string[]=[],g=globalThis as any,had=g.WebSocketRequestResponsePair;g.WebSocketRequestResponsePair=class{};
  try{new Sala({storage:{sql:{exec:(q:string)=>{said.push(q);return{toArray:()=>[]};}}},setWebSocketAutoResponse(){},getWebSockets:()=>[]} as any,{} as any);}finally{g.WebSocketRequestResponsePair=had;}
  assert.equal(said.length,1);assert.match(said[0],/^SELECT/);
});
