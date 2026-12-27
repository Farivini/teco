const TTL = 15 * 60_000, WINDOW = 60_000, MAX_GRANTS = 60;
const enc = new TextEncoder();
export function json(body,status=200) {
  return Response.json(body,{status,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
}
const hash = async value => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(value))), b=>b.toString(16).padStart(2,"0")).join("");
async function equal(a,b) {
  const aa=await hash(a),bb=await hash(b);
  let v=0; for(let i=0;i<aa.length;i++) v |= aa.charCodeAt(i)^bb.charCodeAt(i);
  return v===0;
}
export const configured = env => typeof env.RTK_API_TOKEN==="string" && env.RTK_API_TOKEN.length>=20 && typeof env.VOZ_PIN==="string" && env.VOZ_PIN.length>=8 && [env.RTK_ACCOUNT_ID,env.RTK_APP_ID,env.RTK_MEETING_ID].every(x=>typeof x==="string"&&/^[a-f0-9-]{32,36}$/i.test(x));
async function body(req) {
  const reader=req.body?.getReader(); if(!reader) throw Error("body");
  let size=0, blocks=[];
  while(true) { const {done,value}=await reader.read(); if(done) break; size+=value.length; if(size>4096){await reader.cancel(); throw Error("body");} blocks.push(value); }
  const all=new Uint8Array(size); let pos=0; for(const b of blocks){all.set(b,pos);pos+=b.length;}
  return JSON.parse(new TextDecoder().decode(all));
}
const base = env => "https://api.cloudflare.com/client/v4/accounts/"+env.RTK_ACCOUNT_ID+"/realtime/kit/"+env.RTK_APP_ID+"/meetings/"+env.RTK_MEETING_ID;
export class Piloto {
  constructor(state,env){this.state=state;this.env=env;this.tail=Promise.resolve();}
  run(fn){const next=this.tail.then(fn,fn);this.tail=next.catch(()=>{});return next;}
  fetch(req){return this.run(()=>this.handle(req));}
  alarm(){return this.run(async()=>{const data=await this.load();await this.cleanup(data);await this.save(data);});}
  async load(){return await this.state.storage.get("data") ?? {slots:[], attempts:{}, global:{start:0,n:0}, grants:0};}
  async save(data){
    await this.state.storage.put("data",data);
    if(data.slots.length) await this.state.storage.setAlarm(Math.max(Date.now()+1000,Math.min(...data.slots.map(s=>s.retryAt||s.expires))));
    else await this.state.storage.deleteAlarm();
  }
  async api(path,method,payload,allowMissing=false){
    const r=await fetch(base(this.env)+path,{method,headers:{Authorization:"Bearer "+this.env.RTK_API_TOKEN,"Content-Type":"application/json"},body:payload===undefined?undefined:JSON.stringify(payload),signal:AbortSignal.timeout(8000)});
    if(allowMissing&&r.status===404) return null;
    if(!r.ok) throw Error("Realtime HTTP "+r.status);
    const result=await r.json(); if(!result.success) throw Error("Realtime rejeitou operação");
    return result.data;
  }
  async remove(s){
    // Do not release the seat until the remote participant is kicked and deleted.
    // Expired auth tokens cannot initiate another connection.
    const active=await this.api("/active-session","GET",undefined,true);
    if(active) {
      await this.api("/active-session/kick","POST",{participant_ids:[s.id]},true);
    }
    await this.api("/participants/"+encodeURIComponent(s.id),"DELETE",undefined,true);
  }
  async cleanup(data){
    const now=Date.now();
    for(const s of [...data.slots]) {
      if((s.retryAt||s.expires)>now) continue;
      try { await this.remove(s); data.slots=data.slots.filter(t=>t!==s); }
      catch { s.retryAt=now+30_000; }
    }
    for(const [k,v] of Object.entries(data.attempts)) if(now-v.start>=WINDOW) delete data.attempts[k];
  }
  async handle(req){
    if(!configured(this.env)) return json({error:"Piloto ainda não configurado pelo dono."},503);
    let b;try{b=await body(req);}catch{return json({error:"Pedido inválido."},400);}
    if(!b||typeof b!=="object")return json({error:"Pedido inválido."},400);
    const data=await this.load(); await this.cleanup(data);
    if(new URL(req.url).pathname==="/api/leave"){
      if(typeof b.authToken!=="string"||b.authToken.length>2048)return json({error:"Pedido inválido."},400);
      const h=await hash(b.authToken); const s=data.slots.find(x=>x.hash===h);
      if(s){s.expires=Date.now();s.retryAt=0;await this.cleanup(data);}
      await this.save(data);return json({ok:true});
    }
    const now=Date.now(), ip=req.headers.get("CF-Connecting-IP")||"local";
    // HMAC-like keyed hash: no raw IP is persisted; short-lived rate counters.
    const k=await hash(this.env.VOZ_PIN+"\0"+ip);
    if(now-data.global.start>=WINDOW)data.global={start:now,n:0};
    const count=data.attempts[k]??{start:now,n:0};
    if(data.global.n>=100||count.n>=12){await this.save(data);return json({error:"Muitas tentativas. Aguarde um minuto."},429);}
    count.n++;data.attempts[k]=count;data.global.n++;
    if(typeof b.pin!=="string"||b.pin.length>128||!await equal(b.pin,this.env.VOZ_PIN)){await this.save(data);return json({error:"PIN incorreto."},401);}
    const name=typeof b.nick==="string"?b.nick.trim().normalize("NFC"):"";
    if(!name||name.length>24||/[\p{C}]/u.test(name)){await this.save(data);return json({error:"Use um apelido de 1 a 24 caracteres."},400);}
    if(data.slots.length>=5){await this.save(data);return json({error:"Sala cheia (5 pessoas)."},409);}
    if(data.grants>=MAX_GRANTS){await this.save(data);return json({error:"Limite total deste piloto atingido."},429);}
    const expires=now+TTL; data.grants++; await this.save(data);
    let participant;
    try{
      participant=await this.api("/participants","POST",{name,preset_name:"teco_voice",custom_participant_id:crypto.randomUUID(),token:{expires_on:new Date(expires).toISOString()}});
      if(!participant?.id||typeof participant.token!=="string")throw Error("Resposta incompleta");
      data.slots.push({id:participant.id,hash:await hash(participant.token),expires});
      await this.save(data);
      return json({authToken:participant.token,expiresAt:expires});
    }catch{
      // Never return API token, raw API response or exception to browser.
      if(participant?.id){try{await this.remove({id:participant.id});}catch{}}
      return json({error:"Não foi possível criar o participante. Confira a configuração do piloto."},502);
    }
  }
}
