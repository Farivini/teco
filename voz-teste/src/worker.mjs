import {assets} from "./generated.mjs";
import {Piloto,json,configured} from "./room.mjs";
export {Piloto};
const baseHeaders={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","X-Frame-Options":"DENY","Permissions-Policy":"camera=(), microphone=(self), display-capture=()","Content-Security-Policy":"default-src 'none'; script-src 'self' blob:; style-src 'self'; connect-src 'self' https: wss:; media-src 'self' blob:; worker-src 'self' blob:; img-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"};
export default {async fetch(req,env){
  const u=new URL(req.url);
  if(req.method==="GET"&&u.pathname==="/saude")return json({ok:true,configured:configured(env),version:"voz-teste-1"});
  if(req.method==="POST"&&["/api/join","/api/leave"].includes(u.pathname)){
    if(req.headers.get("Origin")!==u.origin||!req.headers.get("Content-Type")?.startsWith("application/json"))return json({error:"Origem inválida."},403);
    return env.PILOTO.getByName("piloto").fetch(req);
  }
  if(req.method!=="GET")return json({error:"Método não permitido."},405);
  const a=assets[u.pathname==="/"?"/index.html":u.pathname];if(!a)return json({error:"Não encontrado."},404);
  const bytes=Uint8Array.from(atob(a.data),c=>c.charCodeAt(0));
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")),{headers:{...baseHeaders,"Content-Type":a.type}});
}};
