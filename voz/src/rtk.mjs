// Adaptado do piloto 3: sem dados pessoais, sem token em log ou erro.
export const TTL=60*60_000, TIMEOUT=8_000;
export const anota=(evento,dados={})=>console.log(JSON.stringify({evento,...dados}));
export const configured=env=>typeof env.RTK_API_TOKEN==="string"&&env.RTK_API_TOKEN.length>=20&&[env.RTK_ACCOUNT_ID,env.RTK_APP_ID].every(v=>typeof v==="string"&&/^[a-f0-9-]{32,36}$/i.test(v));
export class RTK {
  constructor(env,fetcher=(...args)=>fetch(...args),timeout=TIMEOUT){this.env=env;this.fetcher=fetcher;this.timeout=timeout;}
  async api(path,method="GET",payload,allowMissing=false){
    const base="https://api.cloudflare.com/client/v4/accounts/"+this.env.RTK_ACCOUNT_ID+"/realtime/kit/"+this.env.RTK_APP_ID;
    const controller=new AbortController();
    let timer;
    try{
      return await Promise.race([new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error("timeout"));},this.timeout);}), (async()=>{
        const r=await this.fetcher(base+path,{method,headers:{Authorization:"Bearer "+this.env.RTK_API_TOKEN,"Content-Type":"application/json"},body:payload===undefined?undefined:JSON.stringify(payload),signal:controller.signal});
        if(allowMissing&&r.status===404)return null;
        if(!r.ok)throw Error("realtime");
        const result=await r.json();if(!result.success)throw Error("realtime");
        return result.data;
      })()]);
    }finally{clearTimeout(timer);}
  }
  async createMeeting(title){
    const d=await this.api("/meetings","POST",{title,record_on_start:false,live_stream_on_start:false,persist_chat:false,transcribe_on_end:false,summarize_on_end:false});
    if(!d?.id)throw Error("realtime");return d.id;
  }
  async findMeeting(title){
    const d=await this.api("/meetings?search="+encodeURIComponent(title));
    return Array.isArray(d)?d.filter(x=>x.title===title&&x.status==="ACTIVE").map(x=>x.id):[];
  }
  async add(meeting,lugar,custom,expires){
    const d=await this.api("/meetings/"+encodeURIComponent(meeting)+"/participants","POST",{name:"Jogador "+lugar,preset_name:"teco_voice",custom_participant_id:custom,token:{expires_on:new Date(expires).toISOString()}});
    if(!d?.id||typeof d.token!=="string")throw Error("realtime");return {id:d.id,token:d.token};
  }
  async findParticipant(meeting,custom){
    const d=await this.api("/meetings/"+encodeURIComponent(meeting)+"/participants");
    if(!Array.isArray(d))throw Error("realtime");return d.filter(x=>x.custom_participant_id===custom).map(x=>x.id);
  }
  async remove(meeting,id){await this.api("/meetings/"+encodeURIComponent(meeting)+"/participants/"+encodeURIComponent(id),"DELETE",undefined,true);}
  async close(meeting){await this.api("/meetings/"+encodeURIComponent(meeting),"PATCH",{status:"INACTIVE"},true);}
}
