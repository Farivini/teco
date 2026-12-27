import test from "node:test";
import assert from "node:assert/strict";
import {Miniflare,convertV4MiniflareOptions} from "miniflare";
import {readFile} from "node:fs/promises";
test("RPC Voz em workerd local, DO SQLite e HTTP 404; provedor substituído",async()=>{
  const requests=[];let meeting=0,participant=0;
  const fake=async req=>{
    const u=new URL(req.url),p=u.pathname.split("/").pop();
    assert.equal(u.hostname,"api.cloudflare.com");
    const data=req.method==="POST"?await req.json():null;
    requests.push({method:req.method,p,data});
    if(req.method==="POST"&&p==="meetings")return Response.json({success:true,data:{id:"m"+(++meeting)}});
    if(req.method==="POST"&&p==="participants")return Response.json({success:true,data:{id:"p"+(++participant),token:"fake-token-"+participant}});
    if(req.method==="DELETE"||req.method==="PATCH")return Response.json({success:true,data:{}});
    throw Error("unexpected fake request");
  };
  const mf=new Miniflare(convertV4MiniflareOptions({workers:[{
    name:"caller",modules:true,script:`export default {async fetch(req,env){const a=await req.json();return Response.json(await env.VOZ[a.method](a.args)??null)}}`,
    serviceBindings:{VOZ:{name:"teco-voz",entrypoint:"Voz"}},compatibilityDate:"2026-12-23"
  },{
    name:"teco-voz",modules:true,script:await readFile(new URL("../dist/index.js",import.meta.url),"utf8"),compatibilityDate:"2026-12-23",
    durableObjects:{SALAS:{className:"SalaVoz",useSQLite:true},ORCAMENTO:{className:"OrcamentoVoz",useSQLite:true}},
    bindings:{RTK_API_TOKEN:"fake-only-token-not-real",RTK_ACCOUNT_ID:"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",RTK_APP_ID:"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"},
    outboundService:fake
  }]}));
  try{
    const req=async(method,args)=>await (await mf.dispatchFetch("http://localhost/",{method:"POST",body:JSON.stringify({method,args})})).json();
    const sala="abcdef",membro="00000000-0000-4000-8000-000000000001";
    assert.deepEqual(await req("entrar",{sala:"bad!",membro,lugar:1}),{ok:false,motivo:"fora"});
    const a=await req("entrar",{sala,membro,lugar:1});assert.equal(a.ok,true);assert.equal(a.token,"fake-token-1");
    assert.equal(await req("sair",{sala,membro}),null);
    assert.equal(requests.filter(x=>x.method==="PATCH").length,1);
    assert.equal(requests.find(x=>x.p==="participants").data.name,"Jogador 1");
    const rtk=requests.find(x=>x.p==="meetings").data;assert.equal(rtk.record_on_start,false);assert.equal(rtk.transcribe_on_end,false);assert.equal(rtk.summarize_on_end,false);
    assert.equal((await (await mf.getWorker("teco-voz")).fetch("http://localhost/")).status,404);
  }finally{await mf.dispose();}
});
