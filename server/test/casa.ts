import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import WebSocket from 'ws';

const at=(p:string)=>fileURLToPath(new URL(p,import.meta.url));
export const delay=(ms:number)=>new Promise(r=>setTimeout(r,ms));
const bundle=async(entry:string)=>(await build({entryPoints:[at(entry)],bundle:true,format:'esm',target:'es2022',write:false,external:['cloudflare:workers']})).outputFiles[0].text;
export async function until<T>(fn:()=>T|undefined|false,what:string,ms=9000){const stop=Date.now()+ms;for(;;){const v=fn();if(v)return v;if(Date.now()>stop)throw Error('Não aconteceu: '+what);await delay(20);}}
const origin='http://localhost:4173', date='2026-12-23';

/** A sala e o serviço de voz de verdade, os dois rodando; só a API da Cloudflare é de mentira. */
export async function house(voz=true){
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
    const ws=new WebSocket(base.replace('http','ws')+'/room/'+code,{origin}),c={ws,voice:[] as any[],errors:[] as any[],state:undefined as any,facts:[] as any[],closed:undefined as undefined|{code:number;reason:string},me:'',say:(m:object)=>ws.send(JSON.stringify(m))};
    ws.on('message',raw=>{const m=JSON.parse(String(raw));if(m.type==='state'){c.state=m.state;c.me=m.me;}else if(m.type==='voice')c.voice.push(m);else if(m.type==='error')c.errors.push(m);else c.facts.push(m);});
    ws.on('close',(code,reason)=>{c.closed={code,reason:String(reason)};});ws.on('error',()=>{});
    await new Promise<void>((ok,no)=>{ws.on('open',()=>ok());ws.on('error',no);});c.say({type:'hello',...person(i)});await until(()=>c.me,'entrar na sala');return c;
  };
  return {api,code,enter,close:()=>mf.dispose()};
}
