import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import WebSocket from 'ws';
import { Sala } from '../src/sala.ts';

const at=(p:string)=>fileURLToPath(new URL(p,import.meta.url)), delay=(ms:number)=>new Promise(r=>setTimeout(r,ms));
const bundle=async(entry:string)=>(await build({entryPoints:[at(entry)],bundle:true,format:'esm',target:'es2022',write:false,external:['cloudflare:workers']})).outputFiles[0].text;
async function until<T>(fn:()=>T|undefined|false,what:string,ms=9000){const stop=Date.now()+ms;for(;;){const v=fn();if(v)return v;if(Date.now()>stop)throw Error('Não aconteceu: '+what);await delay(20);}}
const origin='http://localhost:4173', date='2026-12-23';

/** A sala e o serviço de voz de verdade, os dois rodando; só a API da Cloudflare é de mentira. */
async function house(voz=true){
  const api={live:new Map<string,string>(),names:[] as string[],closed:0,slow:0,broken:false};let n=0;
  const provider=async(req:any)=>{
    const p=new URL(req.url).pathname.split('/');if(api.slow)await delay(api.slow);if(api.broken)return Response.json({success:false},{status:500});
    const ok=(data:unknown)=>Response.json({success:true,data});
    if(req.method==='POST'&&p.at(-1)==='meetings')return ok({id:'m'+ ++n});
    if(req.method==='POST'){const b=await req.json(),id='p'+ ++n;api.live.set(id,b.name);api.names.push(JSON.stringify(b));return ok({id,token:'passe-'+id});}
    if(req.method==='DELETE'){api.live.delete(p.at(-1)!);return ok({});}
    if(req.method==='PATCH')api.closed++;return ok(req.method==='GET'?[]:{});
  };
  const [sala,service]=await Promise.all([bundle('../src/index.ts'),bundle('../../voz/src/index.mjs')]);
  const mf=new Miniflare(convertV4MiniflareOptions({workers:[
    {name:'teco-sala',modules:true,script:sala,compatibilityDate:date,bindings:{ORIGENS:'http://localhost'},durableObjects:{SALA:{className:'Sala',useSQLite:true},PORTARIA:{className:'Portaria',useSQLite:true}},...(voz?{serviceBindings:{VOZ:{name:'teco-voz',entrypoint:'Voz'}}}:{})},
    ...(voz?[{name:'teco-voz',modules:true,script:service,compatibilityDate:date,durableObjects:{SALAS:{className:'SalaVoz',useSQLite:true},ORCAMENTO:{className:'OrcamentoVoz',useSQLite:true}},bindings:{RTK_API_TOKEN:'chave-de-mentira-para-teste',RTK_ACCOUNT_ID:'a'.repeat(32),RTK_APP_ID:'b'.repeat(32)},outboundService:provider}]:[]),
  ]} as any) as any);
  const base=(await mf.ready).origin, person=(i:number)=>({nick:'V'+i,key:'chave-de-teste-numero-'+i,shooter:'tradicional',version:'v'});
  const code=(await (await fetch(base+'/create',{method:'POST',body:JSON.stringify(person(0)),headers:{Origin:origin,'Content-Type':'application/json'}})).json() as any).code as string;
  const enter=async(i:number)=>{
    const ws=new WebSocket(base.replace('http','ws')+'/room/'+code,{origin}),c={ws,voice:[] as any[],errors:[] as any[],state:undefined as any,me:'',say:(m:object)=>ws.send(JSON.stringify(m))};
    ws.on('message',raw=>{const m=JSON.parse(String(raw));if(m.type==='state'){c.state=m.state;c.me=m.me;}else if(m.type==='voice')c.voice.push(m);else if(m.type==='error')c.errors.push(m);});
    await new Promise<void>((ok,no)=>{ws.on('open',()=>ok());ws.on('error',no);});c.say({type:'hello',...person(i)});await until(()=>c.me,'entrar na sala');return c;
  };
  return {api,code,enter,close:()=>mf.dispose()};
}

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
