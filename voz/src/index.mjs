import {WorkerEntrypoint,DurableObject} from "cloudflare:workers";
import {RTK,configured,anota} from "./rtk.mjs";
import {Room,salaOk,membroOk,lugarOk} from "./room.mjs";
import {Budget} from "./budget.mjs";
const fora={ok:false,motivo:"fora"};
const obj=(binding,name)=>binding.get(binding.idFromName(name));
export class OrcamentoVoz extends DurableObject {
  constructor(ctx,env){super(ctx,env);this.budget=new Budget(ctx.storage);}
  reserve(id,start,end){return this.budget.reserve(id,start,end);}
  settle(id,at){return this.budget.settle(id,at);}
  block(id){return this.budget.block(id);}
}
export class SalaVoz extends DurableObject {
  constructor(ctx,env){super(ctx,env);this.room=new Room(ctx.storage,new RTK(env),obj(env.ORCAMENTO,"global"));}
  entrar(data){return this.room.entrar(data);}
  sair(data){return this.room.sair(data);}
  encerrar(){return this.room.encerrar();}
  alarm(){return this.room.alarm();}
}
export class Voz extends WorkerEntrypoint {
  async entrar(data){
    if(!configured(this.env)||!salaOk(data?.sala)||!membroOk(data?.membro)||!lugarOk(data?.lugar))return fora;
    try{return await obj(this.env.SALAS,data.sala.toLowerCase()).entrar({membro:data.membro.toLowerCase(),lugar:data.lugar});}catch{anota("voz_falha_rpc");return fora;}
  }
  async sair(data){
    if(!salaOk(data?.sala)||!membroOk(data?.membro))return;
    try{await obj(this.env.SALAS,data.sala.toLowerCase()).sair({membro:data.membro.toLowerCase()});}catch{anota("voz_falha_rpc");}
  }
  async encerrar(data){
    if(!salaOk(data?.sala))return;
    try{await obj(this.env.SALAS,data.sala.toLowerCase()).encerrar();}catch{anota("voz_falha_rpc");}
  }
}
export default {fetch(){return new Response(null,{status:404});}};
