import { Sala } from './sala.ts';
import { Portaria } from './portaria.ts';
export { Sala, Portaria };
export type Env = { SALA: DurableObjectNamespace; PORTARIA: DurableObjectNamespace; ORIGENS: string; DONO?: string };
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const codeOk = (code:string) => /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/.test(code);
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), n=>alphabet[n&31]).join('');
const json = (value:unknown,status=200) => Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
const error = (message:string,status=400)=>json({ok:false,error:message},status);
export function allowed(origin:string, list:string) {
  try {
    const u=new URL(origin);
    if(u.origin!==origin) return false;
    return list.split(',').map(x=>x.trim()).some(x=>{
      if(x==='https://teco-git-*-farivinis-projects.vercel.app')return /^https:\/\/teco-git-[a-z0-9-]+-farivinis-projects\.vercel\.app$/.test(origin);
      if(x==='http://localhost'||x==='http://127.0.0.1')return u.protocol==='http:'&&u.hostname===new URL(x).hostname;
      return x===origin;
    });
  } catch {return false;}
}
const call=(stub:DurableObjectStub,route:string,data:unknown)=>stub.fetch(new Request('https://internal'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}));
async function clientId(req:Request) {
  const ip=req.headers.get('CF-Connecting-IP')??'local';
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(ip))),n=>n.toString(16).padStart(2,'0')).join('');
}
async function readBody(req:Request) {
  const max=4096, length=req.headers.get('Content-Length');
  if (length && Number(length)>max) throw new Error('size');
  const reader=req.body?.getReader();
  if(!reader) throw new Error('empty');
  const decoder=new TextDecoder(); let bytes=0,text='';
  try {for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>max){await reader.cancel();throw new Error('size');}text+=decoder.decode(value,{stream:true});}}
  finally{reader.releaseLock();}
  return JSON.parse(text+decoder.decode());
}
export default {
  async fetch(req:Request,env:Env):Promise<Response> {
    const url=new URL(req.url), origin=req.headers.get('Origin');
    if(url.pathname==='/saude'&&req.method==='GET')return json({ok:true,version:'sala-1'});
    if(!origin||!allowed(origin,env.ORIGENS))return error('Origem não permitida.',403);
    const cors=(res:Response)=>{if(res.status===101)return res; const out=new Response(res.body,res);out.headers.set('Access-Control-Allow-Origin',origin);out.headers.set('Vary','Origin');out.headers.set('Access-Control-Allow-Headers','Content-Type, Authorization');out.headers.set('Access-Control-Allow-Methods','POST, GET, OPTIONS');return out;};
    if(req.method==='OPTIONS')return cors(new Response(null,{status:204}));
    const gate=env.PORTARIA.getByName('portaria');
    try {
      const match=url.pathname.match(/^\/room\/([A-Z2-9]+)$/);
      if(match&&codeOk(match[1])&&req.headers.get('Upgrade')?.toLowerCase()==='websocket'){
        const pass=await call(gate,'/room-attempt',{clientId:await clientId(req)});
        if(!(await pass.json<{ok:boolean}>()).ok)return cors(error('Muitas tentativas. Aguarde.',429));
        return cors(await env.SALA.getByName(match[1]).fetch(req));
      }
      if(req.method!=='POST')return cors(error('Rota inválida.',404));
      let body:any;try{body=await readBody(req);}catch(e){return cors(error(e instanceof Error&&e.message==='size'?'Mensagem grande demais.':'Pedido inválido.',e instanceof Error&&e.message==='size'?413:400));}
      if(url.pathname==='/create'){
        const pass=await call(gate,'/room-permit',{clientId:await clientId(req)});
        if(!(await pass.json<{ok:boolean}>()).ok)return cors(error('Limite de salas por hora. Aguarde.',429));
        if(typeof body?.version!=='string'||!/^[-a-zA-Z0-9_]{1,80}$/.test(body.version))return cors(error('Versão inválida.'));
        const claim=await call(gate,'/claim',{nick:body.nick,key:body.key});const profile=await claim.json<{ok:boolean,error?:string,profile?:{nick:string}}>();
        if(!profile.ok)return cors(error(profile.error??'Nick indisponível.',403));
        for(let i=0;i<8;i++){const code=newCode();const res=await call(env.SALA.getByName(code),'/init',{code,version:body.version,creatorNick:profile.profile?.nick});if((await res.json<{ok:boolean}>()).ok)return cors(json({ok:true,code}));}
        return cors(error('Não consegui criar uma sala. Tente de novo.',503));
      }
      if(url.pathname==='/profile'||url.pathname==='/transfer'){
        const pass=await call(gate,'/room-attempt',{clientId:await clientId(req)});
        if(!(await pass.json<{ok:boolean}>()).ok)return cors(error('Muitas tentativas. Aguarde.',429));
        if(url.pathname==='/profile')return cors(await call(gate,'/claim',body));
        return cors(await call(gate,'/transfer',body));
      }
      if(url.pathname==='/admin'){
        const key=req.headers.get('Authorization')?.replace(/^Bearer /,'')??'';
        return cors(await call(gate,'/admin',{...body,key,clientId:await clientId(req)}));
      }
      return cors(error('Rota inválida.',404));
    }catch{return cors(error('Pedido inválido ou serviço indisponível.'));}
  }
} satisfies ExportedHandler<Env>;
