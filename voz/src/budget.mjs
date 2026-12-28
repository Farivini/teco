export const CAP=9000*60000;
export function meses(start,end){
  const result={};
  while(start<end){
    const d=new Date(start),key=d.toISOString().slice(0,7),next=Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,1);
    const stop=Math.min(end,next);result[key]=(result[key]??0)+stop-start;start=stop;
  }
  return result;
}
// Reservas atômicas em um único objeto. Conservador: conta tempo desde emissão,
// incluindo silêncio; estornos só após remoção verificada no provedor.
export class Budget {
  constructor(storage,cap=CAP,now=Date.now){this.storage=storage;this.cap=cap;this.now=now;}
  async reserve(id,start,end){
    return this.storage.transaction(async tx=>{
      // A reserva cobre toda a hora. Só há risco de minutos não
      // reservados quando uma reserva ainda não acertada vence.
      const holds=await tx.list({prefix:"r:"}),now=this.now();
      if([...holds.values()].some(hold=>hold.end<=now))return "fora";
      if(holds.has("r:"+id))return "ok";
      const used=await tx.get("used")??{}, portions=meses(start,end);
      if(Object.entries(portions).some(([m,n])=>(used[m]??0)+n>this.cap))return "teto";
      for(const [m,n] of Object.entries(portions))used[m]=(used[m]??0)+n;
      await tx.put("used",used);await tx.put("r:"+id,{start,end});return "ok";
    });
  }
  async settle(id,at){
    return this.storage.transaction(async tx=>{
      const hold=await tx.get("r:"+id);if(!hold)return;
      const used=await tx.get("used")??{};
      for(const [m,n] of Object.entries(meses(hold.start,hold.end)))used[m]=Math.max(0,(used[m]??0)-n);
      for(const [m,n] of Object.entries(meses(hold.start,Math.max(at,hold.start))))used[m]=(used[m]??0)+n;
      await tx.put("used",used);await tx.delete("r:"+id);
    });
  }
}
