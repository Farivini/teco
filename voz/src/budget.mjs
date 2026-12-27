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
  constructor(storage,cap=CAP){this.storage=storage;this.cap=cap;}
  async reserve(id,start,end){
    return this.storage.transaction(async tx=>{
      if(await tx.get("r:"+id))return true;
      if(Object.keys(await tx.get("blocked")??{}).length)return false;
      const used=await tx.get("used")??{}, portions=meses(start,end);
      if(Object.entries(portions).some(([m,n])=>(used[m]??0)+n>this.cap))return false;
      for(const [m,n] of Object.entries(portions))used[m]=(used[m]??0)+n;
      await tx.put("used",used);await tx.put("r:"+id,{start,end});return true;
    });
  }
  async block(id){
    return this.storage.transaction(async tx=>{const blocked=await tx.get("blocked")??{};blocked[id]=true;await tx.put("blocked",blocked);});
  }
  async settle(id,at){
    return this.storage.transaction(async tx=>{
      const blocked=await tx.get("blocked")??{};
      if(blocked[id]){delete blocked[id];await tx.put("blocked",blocked);}
      const hold=await tx.get("r:"+id);if(!hold)return;
      const used=await tx.get("used")??{};
      for(const [m,n] of Object.entries(meses(hold.start,hold.end)))used[m]=Math.max(0,(used[m]??0)-n);
      for(const [m,n] of Object.entries(meses(hold.start,Math.max(at,hold.start))))used[m]=(used[m]??0)+n;
      await tx.put("used",used);await tx.delete("r:"+id);
    });
  }
}
