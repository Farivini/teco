import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, AID } from '../../src/street/match.ts';
import { RING } from '../../src/street/field.ts';
import { delay, house, until } from './casa.ts';

test('quem insiste acima do limite é desligado, e a sala segue para os outros',async()=>{
  const h=await house(false);try{
    const a=await h.enter(0),b=await h.enter(1);await until(()=>a.state.players.length===2,'os dois na sala');
    for(let i=0;i<300&&!b.closed;i++)b.say({type:'nada'});
    assert.equal((await until(()=>b.closed,'conexão cortada')).code,1008);assert.ok(b.errors.length<40,'também não responde a cada mensagem');
    await until(()=>a.state.players.length===1,'os outros veem que saiu');
    a.say({type:'chat',text:'oi'});await until(()=>a.state.chat.length===1,'a sala responde');
    await h.enter(1);await until(()=>a.state.players.length===2,'quem foi desligado pode voltar');
  }finally{await h.close();}
});
test('mensagem enorme ou torta também conta',async()=>{
  const h=await house(false);try{
    const a=await h.enter(0);for(let i=0;i<120&&!a.closed;i++)a.ws.send(i%2?'x'.repeat(140000):'{');
    assert.equal((await until(()=>a.closed,'conexão cortada')).code,1008);
  }finally{await h.close();}
});
test('dedo nervoso leva aviso, não é desligado',async()=>{
  const h=await house(false);try{
    const a=await h.enter(0);for(let n=0;n<2;n++){for(let i=0;i<20;i++)a.say({type:'ready',ready:i%2===0});await delay(1500);}
    assert.ok(a.errors.some(e=>/Devagar/.test(e.error)));assert.equal(a.closed,undefined);a.say({type:'ready',ready:true});await until(()=>a.state.players[0].ready,'continua valendo');
  }finally{await h.close();}
});
test('revanche: só o dono, e só depois do fim',async()=>{
  const h=await house(false);try{
    const a=await h.enter(0),b=await h.enter(1);for(const c of [a,b])c.say({type:'ready',ready:true});await until(()=>a.state.players.length===2&&a.state.players.every((p:any)=>p.ready),'prontos');
    b.say({type:'again'});a.say({type:'again'});a.say({type:'chat',text:'marca'});await until(()=>a.state.chat.length===1,'pedidos lidos');assert.ok(a.state.players.every((p:any)=>p.ready),'no lobby o pedido não desmarca ninguém');
    a.say({type:'start'});await until(()=>a.state.phase==='play','começou');const c=await h.enter(2),s=a.state;
    const m=new Match(s.seed,s.stake,RING,2,AID,s.players.map((p:any)=>p.shooter),true);b.say({type:'leave'});await until(()=>a.facts.find(f=>f.type==='fact'),'saída');m.leave(1);
    a.say({type:'snapshot',seq:0,snapshot:m.save(),summary:m.summary()});await until(()=>a.facts.find(f=>f.type==='snapshot'),'acerto');for(const x of [a,c])x.say({type:'seen',seq:0});
    await until(()=>c.state.phase==='end','fim');c.say({type:'again'});c.say({type:'chat',text:'de novo'});await until(()=>c.state.chat.length===2,'pedido lido');assert.equal(c.state.phase,'end','quem não é dono não recomeça');
    a.say({type:'again'});await until(()=>c.state.phase==='lobby','o dono recomeça');
  }finally{await h.close();}
});
