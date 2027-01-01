import test from 'node:test';
import assert from 'node:assert/strict';
import { delay, house, until } from './casa.ts';
import { Sala } from '../src/sala.ts';

test('voz: entra com nome neutro, sai, e quem vai embora libera a vaga',async()=>{
  const h=await house();try{
    const a=await h.enter(0),b=await h.enter(1);assert.deepEqual(a.state.voice,[]);
    a.say({type:'voice',on:true});b.say({type:'voice',on:true});
    const [x,y]=await Promise.all([a,b].map(c=>until(()=>c.voice[0],'passe da voz')));
    assert.match(x.token,/^passe-/);assert.notEqual(x.token,y.token);assert.ok(x.dura>59*60000&&x.dura<=60*60000);
    assert.deepEqual([...h.api.live.values()].sort(),['Jogador 1','Jogador 2']);
    for(const sent of h.api.names)assert.ok(!sent.includes('V0')&&!sent.includes('V1')&&!sent.includes(h.code)&&!sent.includes(a.me),'nada que identifique a pessoa sai daqui');
    await until(()=>b.state.voice.length===2,'todos sabem quem está na voz');assert.equal(b.voice.length,1,'o passe de um não vai para o outro');
    assert.ok(!JSON.stringify(b.state).includes('passe-')&&!JSON.stringify(b.state).includes('callAt'));
    a.say({type:'leave'});await until(()=>h.api.live.size===1,'quem saiu da sala sai da voz');
    // O lugar da voz não muda quando a fila de jogadores anda.
    assert.equal(b.state.players[0].id,b.me);assert.equal([...h.api.live.values()][0],'Jogador '+b.state.voice.find((v:any)=>v.id===b.me).lugar);
    b.say({type:'voice',on:false});await until(()=>h.api.live.size===0&&h.api.closed===1,'sala vazia fecha a reunião');await until(()=>b.state.voice.length===0,'lista vazia');
    b.say({type:'voice',on:false});b.say({type:'voice',on:'sim'});assert.equal((await until(()=>b.voice[1],'pedido torto')).ok,false);
  }finally{await h.close();}
});
test('voz lenta ou fora do ar não segura a sala',async()=>{
  const h=await house();try{
    const a=await h.enter(0),b=await h.enter(1);h.api.slow=1500;
    a.say({type:'voice',on:true});const start=Date.now();b.say({type:'chat',text:'oi'});
    await until(()=>a.state.chat.length===1,'chat');assert.ok(Date.now()-start<1000,'o chat passou na frente');assert.equal(a.voice.length,0);
    a.say({type:'voice',on:false}); // desistiu no meio: o passe que chegar depois é jogado fora
    await delay(300);h.api.slow=0;await until(()=>h.api.closed>=1&&h.api.live.size===0,'nada fica aberto',15000);assert.equal(a.voice.length,0);
    h.api.broken=true;b.say({type:'voice',on:true});assert.deepEqual(await until(()=>b.voice[0],'recusa'),{type:'voice',ok:false,motivo:'fora'});
    await until(()=>b.state.voice.length===0,'sem lugar preso');
    for(let i=0;i<8;i++)b.say({type:'voice',on:true});await until(()=>b.voice.some(v=>v.motivo==='calma'),'limite próprio de tentativas');
    b.say({type:'ready',ready:true});await until(()=>a.state.players.some((p:any)=>p.ready),'a sala continua viva');
  }finally{await h.close();}
});
test('sem o serviço de voz a sala funciona e avisa que não tem',async()=>{
  const h=await house(false);try{const a=await h.enter(0);assert.equal(a.state.voice,undefined);a.say({type:'voice',on:true});assert.equal((await until(()=>a.voice[0],'resposta')).ok,false);}finally{await h.close();}
});
test('quem cai tem vinte segundos para voltar; quem sai do jogo, nenhum',()=>{
  const calls:string[]=[],fake:any=Object.create(Sala.prototype),now=Date.now(),player=(id:string,connected:boolean)=>({id,connected});
  fake.env={VOZ:{}};fake.callVoice=(id:string)=>{calls.push(id);return Promise.resolve();};
  fake.state={players:[player('on',true),player('caiu',false),player('faz-tempo',false)],voice:[{id:'on',lugar:1,gone:now-1000},{id:'caiu',lugar:2},{id:'faz-tempo',lugar:3,gone:now-20001},{id:'sumiu',lugar:4}]};
  fake.tidyVoice();assert.deepEqual(calls,['faz-tempo','sumiu']);assert.deepEqual(fake.state.voice.map((v:any)=>v.id),['on','caiu']);
  assert.equal(fake.state.voice[0].gone,undefined);assert.ok(fake.state.voice[1].gone>=now);
});
