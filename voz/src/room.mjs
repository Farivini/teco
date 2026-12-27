import {TTL,anota} from "./rtk.mjs";
const RETRY=30_000, FORA={ok:false,motivo:"fora"}, CHEIA={ok:false,motivo:"cheia"}, TETO={ok:false,motivo:"teto"};
export const salaOk=s=>typeof s==="string"&&/^[0-9a-f]{1,64}$/i.test(s);
export const membroOk=m=>typeof m==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(m);
export const lugarOk=n=>Number.isInteger(n)&&n>=1&&n<=5;
export class Room {
  constructor(storage,rtk,budget,now=Date.now){
    this.storage=storage;this.rtk=rtk;this.budget=budget;this.now=now;
    this.busy=new Set();this.closing=false;this.ending=false;this.creating=null;
    this.ready=storage.get("data").then(d=>{this.data=d??{slots:[]};});
  }
  async persist(){
    // Estado e alarme atualizados em uma transação; nenhum await de rede dentro.
    const data=structuredClone(this.data),now=this.now();
    const deadlines=data.slots.map(s=>s.retryAt??s.expires);
    if(!deadlines.length&&(data.meeting||data.title))deadlines.push(now+RETRY);
    // Sem await entre escritas: o runtime coalesce as operações atomicamente.
    const save=data.slots.length||data.meeting||data.title?this.storage.put("data",data):this.storage.deleteAll();
    const alarm=deadlines.length?this.storage.setAlarm(Math.max(now+1000,Math.min(...deadlines))):this.storage.deleteAlarm();
    await Promise.all([save,alarm]);
  }
  async ensureMeeting(){
    if(this.data.meeting)return this.data.meeting;
    if(this.creating)return this.creating;
    this.creating=(async()=>{
      if(this.data.title){
        // POST interrompido: procurar reunião antes de criar outra; falha fechada.
        const ids=await this.rtk.findMeeting(this.data.title);
        if(ids.length!==1)throw Error("meeting_pending");
        this.data.meeting=ids[0];
      }else{
        this.data.title="Teco "+crypto.randomUUID();this.data.createdAt=this.now();
        await this.persist();
        this.data.meeting=await this.rtk.createMeeting(this.data.title);
      }
      await this.persist();return this.data.meeting;
    })();
    try{return await this.creating;}finally{this.creating=null;}
  }
  async remove(slot){
    // Mantém reserva e lugar em caso de falha no provedor; alarme tenta novamente.
    slot.retryAt=this.now()+RETRY;
    await this.persist();
    try{
      if(this.data.meeting){
        const ids=slot.id?[slot.id]:await this.rtk.findParticipant(this.data.meeting,slot.custom);
        for(const id of ids)await this.rtk.remove(this.data.meeting,id);
      }
      await this.budget.settle(slot.reservation,this.now());
      this.data.slots=this.data.slots.filter(s=>s!==slot);
      await this.persist();anota("voz_saida");return true;
    }catch{
      // A reserva permanece; vencida sem acerto, impede novas autorizações.
      anota("voz_falha_remocao");return false;
    }
  }
  async closeEmpty(){
    if(this.data.slots.length||this.closing||this.creating)return;
    if(!this.data.meeting&&!this.data.title)return;
    this.closing=true;
    try{
      if(!this.data.meeting){
        const ids=await this.rtk.findMeeting(this.data.title);
        // Sem resposta confirmada de criação não reemitir POST; manter reconciliação.
        if(ids.length===0&&this.now()-(this.data.createdAt??0)>=120_000){
          // Nenhum participante recebeu token; busca após janela de reconciliação.
          this.data={slots:[]};await this.persist();return;
        }
        if(ids.length!==1)throw Error("meeting_pending");
        this.data.meeting=ids[0];await this.persist();
      }
      await this.rtk.close(this.data.meeting);
      this.data={slots:[]};
      await this.persist();anota("voz_sala_encerrada");
    }catch{await this.persist();anota("voz_falha_encerramento");}
    finally{this.closing=false;}
  }
  async entrar({membro,lugar}={}){
    await this.ready;
    if(!membroOk(membro)||!lugarOk(lugar)||this.closing||this.ending||this.busy.has(membro))return FORA;
    const old=this.data.slots.find(s=>s.membro===membro);
    if(this.data.slots.some(s=>s.membro!==membro&&s.lugar===lugar)||(!old&&this.data.slots.length>=5))return CHEIA;
    this.busy.add(membro);
    // Marcar lugar antes do primeiro await para não ultrapassar cinco em concorrência.
    const start=this.now(),slot={membro,lugar,custom:crypto.randomUUID(),reservation:crypto.randomUUID(),expires:start+TTL};
    if(old){if(!await this.remove(old)){this.busy.delete(membro);return FORA;}if(old.cancelled||this.ending){this.busy.delete(membro);await this.closeEmpty();return FORA;}if(this.closing||this.data.slots.length>=5||this.data.slots.some(s=>s.lugar===lugar)){this.busy.delete(membro);return CHEIA;}}
    this.data.slots.push(slot);
    try{
      await this.persist();
      const reserved=await this.budget.reserve(slot.reservation,start,slot.expires);
      if(reserved!=="ok"){
        this.data.slots=this.data.slots.filter(s=>s!==slot);await this.persist();await this.closeEmpty();
        if(reserved==="teto"){anota("voz_teto");return TETO;}
        anota("voz_fora");return FORA;
      }
      if(slot.cancelled||this.ending)throw Error("cancelled");
      const meeting=await this.ensureMeeting();
      if(slot.cancelled||this.ending)throw Error("cancelled");
      const participant=await this.rtk.add(meeting,lugar,slot.custom,slot.expires);
      slot.id=participant.id;await this.persist();
      if(slot.cancelled||this.ending||this.now()>=slot.expires)throw Error("cancelled");
      anota("voz_entrada");
      return {ok:true,token:participant.token,expira:slot.expires};
    }catch{
      // Não devolve token numa resposta ambígua. Limpa ou deixa reserva para retry.
      await this.remove(slot);await this.closeEmpty();anota("voz_falha_entrada");return FORA;
    }finally{this.busy.delete(membro);}
  }
  async sair({membro}={}){
    await this.ready;
    if(!membroOk(membro))return;
    const slot=this.data.slots.find(s=>s.membro===membro);
    if(!slot)return; // saída inventada: nenhuma escrita.
    if(this.busy.has(membro)){slot.cancelled=true;slot.retryAt=this.now()+RETRY;await this.persist();return;}
    this.busy.add(membro);
    try{await this.remove(slot);await this.closeEmpty();}finally{this.busy.delete(membro);}
  }
  async encerrar(){
    await this.ready;
    this.ending=true;
    try{await Promise.all(this.data.slots.map(s=>this.sair({membro:s.membro})));await this.closeEmpty();}
    finally{this.ending=false;}
  }
  async alarm(){
    await this.ready;
    await Promise.all(this.data.slots.filter(s=>(s.retryAt??s.expires)<=this.now()).map(s=>this.sair({membro:s.membro})));
    await this.closeEmpty();
    if(this.data.slots.length)await this.persist();
  }
}
