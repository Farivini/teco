// Sala: jogador, espectador e relógios têm uma única fonte (SQLite).
// Nenhuma credencial de nick cruza o limite do hello ou aparece no estado público.
// Wire types mirror Match.save(), avoiding the browser/WebGL dependency graph in the Worker.
type Shot = {angle:number;power:number;firm?:true;up?:true;grip?:'volta'|'esquerda'|'direita'};
type Fact = {event:'timeout'|'leave'|'end';player?:number};
type Snapshot = {seed:number;stake:number;players:number;online:boolean;kit:string[];help:{on:boolean};phase:'order'|'play'|'end';who:number;marbles:{id:number;radius:number;x:number;z:number;place:'ring'|'bag';holder:number;won:boolean}[];rest:({x:number;z:number}|null)[];focus:number[];tired:number[];turns:number[];log:(Shot|Fact)[];departed:number[];ring:{x:number;z:number;radius:number}};

import { anota, tipo } from './registro.ts';
/** Serviço `teco-voz`, sem endereço público. Sem ele a sala funciona igual e o botão de voz não aparece. */
type Voz = {
  entrar(a:{sala:string;membro:string;lugar:number}):Promise<{ok:true;token:string;expira:number}|{ok:false;motivo:'cheia'|'teto'|'fora'}>;
  sair(a:{sala:string;membro:string}):Promise<void>;
  encerrar(a:{sala:string}):Promise<void>;
};
type Env = { PORTARIA: DurableObjectNamespace; VOZ?: Voz };
/** Lugar na voz, de 1 a 5: é fixo enquanto a pessoa está nela, mesmo que a ordem dos jogadores mude. `gone`: quando a conexão caiu. */
type VoiceSeat = { id:string; lugar:number; gone?:number };
type Member = { id:string; nick:string; keyHash:string; shooter:string; bag:number; wins:number; ready:boolean; joined:number; connected:boolean; misses:number; calls?:number; callAt?:number };
type Vote = { id:string; snapshot:Snapshot; summary:string };
type Pending = { seq:number; player:number; shot?:Shot; fact?:Fact; at:number; fallback:number; votes:Vote[]; accepted?:Vote; seen:string[]; openAt?:number };
type State = { code:string; version:string; phase:'lobby'|'play'|'end'; owner:string; creatorNick:string; creatorSeen:boolean; players:Member[]; spectators:Member[]; chat:{nick:string;text:string;at:number}[]; stake:number; activeAt:number; matchId?:string; seed?:number; snapshot?:Snapshot; seq:number; turn:number; deadline?:number; gameDeadline?:number; friendly:boolean; pending?:Pending; correction:number; finishing?:boolean; voice?:VoiceSeat[] };
type Session = { id?:string; at:number; tokens:number; chatAt:number; chatBurst:number; helloUntil:number; client?:string; strikes?:number };
const HOUR=3600000, TTL=24*HOUR, TURN=60000, GAME=600000, FALLBACK=6000, SHOW=4000;
/** Voz: quanto a sala espera quem caiu, quanto espera o serviço, e pedidos de entrada por pessoa (6 de uma vez, depois um a cada 20 s). */
const VOICE_GRACE=20000, VOICE_WAIT=30000, CALLS=6, CALL_EVERY=20000;
/** Mensagem acima do ritmo leva aviso e soma um; some um a cada 5 s. Quem chega a 30 está insistindo, e a conexão é cortada. */
const STRIKES=30, FORGIVE=5000;
const MAX_MESSAGE=131072;
const finite=(v:unknown): v is number => typeof v==='number'&&Number.isFinite(v);
const int=(v:unknown,lo:number,hi:number): v is number => finite(v)&&Number.isInteger(v)&&v>=lo&&v<=hi;
function record(v:unknown): v is Record<string,any> { return !!v&&typeof v==='object'&&!Array.isArray(v); }
function shortHash(v:unknown){let h=2166136261;const s=JSON.stringify(v);for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return(h>>>0).toString(16).padStart(8,'0');}
async function sha(v:string){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v)))).map(n=>n.toString(16).padStart(2,'0')).join('');}
function validShot(s:unknown): s is Shot {
  return record(s)&&Object.keys(s).every(k=>['angle','power','firm','up','grip'].includes(k))&&finite(s.angle)&&Math.abs(s.angle)<=100*Math.PI&&finite(s.power)&&s.power>=0&&s.power<=1&&[undefined,true].includes(s.firm)&&[undefined,true].includes(s.up)&&[undefined,'volta','esquerda','direita'].includes(s.grip);
}
const publicMember=({keyHash,joined,misses,calls,callAt,...m}:Member)=>m;
const json=(v:unknown,status=200)=>Response.json(v,{status});

export class Sala {
  private state?:State;
  private stored=false;
  private queue:Promise<void>=Promise.resolve();
  private serial<T>(task:()=>Promise<T>):Promise<T>{const next=this.queue.then(task);this.queue=next.then(()=>{},()=>{});return next;}
  constructor(private ctx:DurableObjectState,private env:Env){
    // Código inventado não pode deixar rastro: a tabela só nasce quando a sala é criada de verdade.
    this.stored=ctx.storage.sql.exec("SELECT name FROM sqlite_master WHERE type='table' AND name='room'").toArray().length>0;
    const row=this.stored?ctx.storage.sql.exec<{state:string}>('SELECT state FROM room WHERE id=1').toArray()[0]:undefined;
    if(row)this.state=JSON.parse(row.state);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping','pong'));
    // Attachments survive hibernation; establish presence from actual connections.
    this.presence();
  }
  private send(ws:WebSocket,m:unknown){try{ws.send(JSON.stringify(m));}catch{/* Socket may already have closed. */}}
  private fail(ws:WebSocket,error:string){this.send(ws,{type:'error',error});}
  private members(){return this.state?[...this.state.players,...this.state.spectators]:[];}
  private session(ws:WebSocket):Session{return ws.deserializeAttachment() as Session;}
  private sockets(id:string){return this.ctx.getWebSockets().filter(ws=>this.session(ws)?.id===id);}
  private presence(){for(const m of this.members())m.connected=this.sockets(m.id).some(s=>s.readyState===1);}
  private async persist(){
    this.tidyVoice();
    const s=this.state;
    if(!s){if(this.stored){await this.ctx.storage.deleteAlarm();await this.ctx.storage.deleteAll();this.stored=false;}return;}
    if(!this.stored){this.ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS room (id INTEGER PRIMARY KEY CHECK(id=1), state TEXT NOT NULL)');this.stored=true;}
    this.ctx.storage.sql.exec('INSERT INTO room(id,state) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET state=excluded.state',JSON.stringify(s));
    const timers=[s.activeAt+TTL,...this.ctx.getWebSockets().flatMap(ws=>{const a=this.session(ws);return a&&!a.id?[a.helloUntil]:[];}),...(s.voice??[]).flatMap(v=>v.gone?[v.gone+VOICE_GRACE]:[])];
    if(s.phase==='play'){
      if(s.finishing)timers.push(Date.now()+2000);
      else if(s.pending){if(s.pending.openAt)timers.push(s.pending.openAt);else timers.push(s.pending.fallback);}
      else if(s.deadline)timers.push(s.deadline);
      if(s.gameDeadline&&!s.pending&&s.gameDeadline>Date.now())timers.push(s.gameDeadline);
    }
    await this.ctx.storage.setAlarm(Math.max(Date.now()+10,Math.min(...timers)));
  }
  private public(){
    const s=this.state!;
    return {code:s.code,version:s.version,phase:s.phase,owner:s.owner,players:s.players.map(publicMember),spectators:s.spectators.map(publicMember),stake:s.stake,chat:s.chat,matchId:s.matchId,seed:s.seed,snapshot:s.snapshot,turn:s.turn,seq:s.seq,deadline:s.deadline,gameDeadline:s.gameDeadline,friendly:s.friendly,corrections:s.correction,pending:s.pending?{type:s.pending.shot?'shot':'fact',seq:s.pending.seq,player:s.pending.player,shot:s.pending.shot,fact:s.pending.fact,accepted:!!s.pending.accepted}:undefined,voice:this.env.VOZ?(s.voice??[]).map(({id,lugar})=>({id,lugar})):undefined,serverNow:Date.now()};
  }
  private broadcast(message:unknown){for(const ws of this.ctx.getWebSockets())if(this.session(ws)?.id)this.send(ws,message);}
  private stateAll(){const st=this.public();for(const ws of this.ctx.getWebSockets())if(this.session(ws)?.id)this.send(ws,{type:'state',state:st,me:this.session(ws).id});}
  private async desk(path:string,body:unknown){
    const id=this.env.PORTARIA.idFromName('portaria');
    return await this.env.PORTARIA.get(id).fetch(new Request('https://internal'+path,{method:'POST',body:JSON.stringify(body),headers:{'Content-Type':'application/json'}})).then(r=>r.json()) as any;
  }
  fetch(req:Request):Promise<Response>{return this.serial(()=>this.fetchInside(req));}
  private async fetchInside(req:Request):Promise<Response>{
    const u=new URL(req.url);
    if(req.method==='POST'&&u.pathname==='/init'){
      const a=await req.json() as any;
      if(!record(a)||typeof a.code!=='string'||!/^[A-Z0-9]{8}$/.test(a.code)||typeof a.version!=='string'||a.version.length>128||!a.version||typeof a.creatorNick!=='string'||!a.creatorNick)return json({ok:false,error:'Sala inválida.'},400);
      if(this.state)return json({ok:false,error:'Código em uso.'},409);
      this.state={code:a.code,version:a.version,phase:'lobby',owner:'',creatorNick:a.creatorNick,creatorSeen:false,players:[],spectators:[],chat:[],stake:1,activeAt:Date.now(),seq:0,turn:0,friendly:false,correction:0};
      await this.persist();return json({ok:true});
    }
    // Pelo WebSocket o navegador não enxerga um 404: aceita, avisa e fecha, para o jogo não tentar para sempre.
    if(!this.state&&req.headers.get('Upgrade')?.toLowerCase()==='websocket'){const [mine,theirs]=[new WebSocketPair()].flatMap(p=>[p[1],p[0]]);mine.accept();mine.send(JSON.stringify({type:'error',code:'missing',error:'Essa sala não existe mais ou o código está errado.'}));mine.close(1000,'sem sala');return new Response(null,{status:101,webSocket:theirs});}
    if(!this.state)return json({ok:false,error:'Sala não existe.'},404);
    if(req.headers.get('Upgrade')?.toLowerCase()!=='websocket')return json({ok:false,error:'Use o jogo para entrar.'},426);
    if(this.ctx.getWebSockets().length>=28)return json({ok:false,error:'Sala cheia.'},429);
    const pair=new WebSocketPair(),now=Date.now();
    this.ctx.acceptWebSocket(pair[1]);pair[1].serializeAttachment({at:now,tokens:12,chatAt:0,chatBurst:2,helloUntil:now+10000,client:req.headers.get('X-Teco-Cliente')??undefined} satisfies Session);
    await this.persist();return new Response(null,{status:101,webSocket:pair[0]});
  }
  async webSocketMessage(ws:WebSocket,data:string|ArrayBuffer){
    await this.serial(async()=>{
      try{
        const a=this.session(ws),now=Date.now();if(!a||ws.readyState!==1)return; // o que ainda chegar de uma conexão cortada é ignorado
        a.tokens=Math.min(12,a.tokens+(now-a.at)/200);a.strikes=Math.max(0,(a.strikes??0)-(now-a.at)/FORGIVE);a.at=now;
        if(a.tokens<1){
          a.strikes++;ws.serializeAttachment(a);if(a.strikes<STRIKES){this.fail(ws,'Devagar com as mensagens.');return;}
          anota('conexao-cortada');ws.close(1008,'insistiu');await this.disconnected(ws);return;
        }
        a.tokens--;ws.serializeAttachment(a);
        if(!this.state||typeof data!=='string'||data.length>MAX_MESSAGE||new TextEncoder().encode(data).byteLength>MAX_MESSAGE){this.fail(ws,'Mensagem inválida.');return;}
        let msg:any;try{msg=JSON.parse(data);}catch{this.fail(ws,'Mensagem inválida.');return;}
        if(!record(msg)||typeof msg.type!=='string'){this.fail(ws,'Mensagem inválida.');return;}
        await this.expire(now);
        if(msg.type==='hello'){if(a.id)return;await this.hello(ws,msg);return;}
        const member=this.members().find(m=>m.id===a.id);
        if(!member){this.fail(ws,'Entre na sala antes de jogar.');return;}
        this.state.activeAt=now;
        await this.handle(ws,member,msg);
        await this.persist();
      }catch(e){anota('erro-sala',{fase:this.state?.phase??'nenhuma',tipo:tipo(e)});this.fail(ws,'Não deu para processar. Tente novamente.');await this.persist();}
    });
  }
  private async hello(ws:WebSocket,msg:Record<string,any>){
    const s=this.state!,a=this.session(ws);
    if(msg.version!==s.version){this.send(ws,{type:'error',error:'Tem versão nova. Recarregue o jogo.',code:'version'});ws.close(1008,'versao');return;}
    if(typeof msg.nick!=='string'||msg.nick.length>240||typeof msg.key!=='string'||msg.key.length<16||msg.key.length>256||typeof msg.shooter!=='string'||!['tradicional','olho','leitosa','carambola','cafezinho','burcao','acinho','boitata','boca','trovoada'].includes(msg.shooter)){
      this.fail(ws,'Nick, jogadeira ou chave inválidos.');return;
    }
    const auth=await this.desk('/claim',{nick:msg.nick,key:msg.key,clientId:a.client});
    if(!auth.ok){this.send(ws,{type:'error',error:auth.error??'Nick não disponível.',code:'nick'});return;}
    const p=auth.profile,hash=await sha(msg.key);let m=this.members().find(m=>m.nick.toLocaleLowerCase('pt-BR')===String(p.nick).toLocaleLowerCase('pt-BR'));
    if(m&&m.keyHash!==hash){
      // Portaria already validated the current key. A transfer replaces the old device.
      for(const old of this.sockets(m.id))old.close(1008,'nick transferido');m.keyHash=hash;this.dropVoice(m.id);
    }
    const reqWins:Record<string,number>={boitata:3,boca:7,trovoada:15};
    if((reqWins[msg.shooter]??0)>p.wins){this.fail(ws,'Essa jogadeira ainda não foi liberada.');return;}
    if(!m){
      const player=s.phase==='lobby'&&s.players.length<5;
      if(!player&&s.spectators.length>=7){this.fail(ws,'Sala cheia.');return;}
      m={id:crypto.randomUUID(),nick:p.nick,keyHash:hash,shooter:msg.shooter,bag:p.marbles,wins:p.wins,ready:false,joined:Date.now(),connected:true,misses:0};
      (player?s.players:s.spectators).push(m);
    }else{
      if(s.phase!=='play'){m.shooter=msg.shooter;m.ready=false;m.bag=p.marbles;m.wins=p.wins;}
      for(const old of this.sockets(m.id))if(old!==ws)old.close(1000,'reconectado');
    }
    if(!s.creatorSeen&&m.nick===s.creatorNick){s.creatorSeen=true;s.owner=m.id;if(s.spectators.includes(m)){const displaced=s.players.pop();s.spectators=s.spectators.filter(x=>x!==m);if(displaced)s.spectators.push(displaced);s.players.unshift(m);}}
    // Quem criou sai um instante para mandar o link e o celular derruba a conexão: ao voltar, continua no comando.
    else if(s.creatorSeen&&(!s.owner||m.nick===s.creatorNick&&s.phase!=='play'))s.owner=m.id;
    if(s.phase==='lobby')s.stake=Math.min(s.stake,this.maxStake());
    // Hibernating WebSocket tags are immutable. Session lookup is authoritative.
    a.id=m.id;ws.serializeAttachment(a);m.connected=true;
    s.activeAt=Date.now();await this.persist();this.stateAll();
  }
  private async handle(ws:WebSocket,m:Member,msg:Record<string,any>){
    const s=this.state!,owner=s.owner===m.id,p=s.players.indexOf(m);
    if(msg.type==='leave'){
      ws.close(1000,'saiu');m.connected=false;this.dropVoice(m.id);
      if(s.phase==='play'&&p>=0){if(!s.pending)await this.fact({event:'leave',player:p});else m.misses=3;}
      else{s.players=s.players.filter(x=>x!==m);s.spectators=s.spectators.filter(x=>x!==m);}
      if(s.phase==='lobby')this.promote();this.host();this.stateAll();return;
    }
    if(msg.type==='voice'){this.voice(ws,m,p,msg.on);return;}
    if(s.phase!=='play'){
      if(msg.type==='chat'){
        if(typeof msg.text!=='string'||!msg.text.trim()||Array.from(msg.text).length>200){this.fail(ws,'Mensagem de até 200 caracteres.');return;}
        const a=this.session(ws),now=Date.now();a.chatBurst=Math.min(2,a.chatBurst+(now-a.chatAt)/1000);a.chatAt=now;if(a.chatBurst<1){ws.serializeAttachment(a);this.fail(ws,'Espere um instante antes de escrever de novo.');return;}a.chatBurst--;ws.serializeAttachment(a);
        s.chat.push({nick:m.nick,text:msg.text.trim(),at:now});s.chat=s.chat.slice(-50);this.stateAll();return;
      }
      if(msg.type==='ready'&&p>=0&&typeof msg.ready==='boolean'){m.ready=msg.ready;this.stateAll();return;}
      if(msg.type==='stake'&&owner&&int(msg.stake,1,7)){
        s.stake=Math.min(msg.stake,this.maxStake());s.players.forEach(p=>p.ready=false);this.stateAll();return;
      }
      if(msg.type==='again'&&owner&&s.phase==='end'){
        s.phase='lobby';s.snapshot=undefined;s.pending=undefined;s.seq=0;s.turn=0;this.promote();s.players.forEach(p=>p.ready=false);this.stateAll();return;
      }
      if(msg.type==='start'&&owner){
        if(s.players.length<2||s.players.some(p=>!p.ready||!p.connected)){this.fail(ws,'São necessárias duas pessoas e todos prontos.');return;}
        const matchId=crypto.randomUUID(),res=await this.desk('/reserve',{matchId,profiles:s.players.map(p=>({nick:p.nick,keyHash:p.keyHash,shooter:p.shooter})),stake:Math.min(s.stake,this.maxStake())});
        if(!res.ok){this.fail(ws,res.error??'Não foi possível reservar a partida.');return;}
        s.phase='play';s.matchId=matchId;s.seed=crypto.getRandomValues(new Uint32Array(1))[0];s.stake=res.stake;s.friendly=res.friendly;s.snapshot=undefined;s.seq=0;s.turn=0;s.pending=undefined;s.gameDeadline=undefined;s.deadline=Date.now()+TURN;s.correction=0;
        for(const p of s.players){p.misses=0;const r=res.profiles?.find((r:any)=>r.nick===p.nick);if(r){p.bag=r.marbles;p.wins=r.wins;}}
        await this.persist();this.stateAll();return;
      }
      return;
    }
    if(msg.type==='shot'){
      if(p!==s.turn||s.pending||!s.deadline||msg.seq!==s.seq||!validShot(msg.shot)){this.fail(ws,'Não é sua vez, ou teco inválido.');return;}
      m.misses=0;s.pending={seq:s.seq,player:p,shot:msg.shot,at:Date.now(),fallback:Date.now()+FALLBACK,votes:[],seen:[]};s.deadline=undefined;
      await this.persist();this.broadcast({type:'shot',seq:s.seq,shot:msg.shot,player:p});return;
    }
    if(msg.type==='snapshot'){
      const q=s.pending;if(q?.accepted&&q.seq===msg.seq)return;if(!q&&int(msg.seq,0,s.seq-1))return;if(!q||q.seq!==msg.seq||p<0||s.snapshot?.departed.includes(p)||!this.validSnapshot(msg.snapshot)||msg.summary!==shortHash(msg.snapshot)){this.fail(ws,'Retrato inválido.');return;}
      if(q.votes.some(v=>v.id===m.id))return;
      q.votes.push({id:m.id,snapshot:msg.snapshot,summary:msg.summary});
      await this.consensus();return;
    }
    if(msg.type==='seen'&&s.pending?.accepted&&msg.seq===s.pending.seq){
      if(!s.pending.seen.includes(m.id))s.pending.seen.push(m.id);
      await this.maybeOpen();return;
    }
  }
  /** Só reserva o lugar. A chamada ao serviço de voz sai por fora da fila da sala: lenta ou quebrada, ela não segura a partida. */
  private voice(ws:WebSocket,m:Member,p:number,on:unknown){
    const s=this.state!,now=Date.now();
    if(on===false){if(this.dropVoice(m.id))this.stateAll();return;}
    if(on!==true||!this.env.VOZ||p<0){this.send(ws,{type:'voice',ok:false,motivo:'fora'});return;}
    m.calls=Math.min(CALLS,(m.calls??CALLS)+(now-(m.callAt??now))/CALL_EVERY);m.callAt=now;
    if(m.calls<1){this.send(ws,{type:'voice',ok:false,motivo:'calma'});return;}m.calls--;
    this.tidyVoice();const seats=s.voice??=[];let seat=seats.find(v=>v.id===m.id);
    if(!seat){const lugar=[1,2,3,4,5].find(n=>!seats.some(v=>v.lugar===n));if(!lugar){this.send(ws,{type:'voice',ok:false,motivo:'cheia'});return;}seat={id:m.id,lugar};seats.push(seat);}
    this.stateAll();this.ctx.waitUntil(this.enterVoice(ws,seat));
  }
  private async enterVoice(ws:WebSocket,seat:VoiceSeat){
    const {id,lugar}=seat;
    const r=await this.callVoice(id,v=>v.entrar({sala:this.ctx.id.toString(),membro:id,lugar}));
    await this.serial(async()=>{
      const s=this.state;if(!s?.voice?.includes(seat))return; // saiu (ou saiu e pediu de novo) enquanto entrava: o `sair` já está na fila desta pessoa
      if(r?.ok){this.send(ws,{type:'voice',ok:true,token:r.token,dura:r.expira-Date.now()});return;}
      this.dropVoice(id);await this.persist();this.stateAll();
      this.send(ws,{type:'voice',ok:false,motivo:r?.motivo==='teto'?'teto':'fora'}); // 'cheia' aqui é um lugar que ainda está sendo liberado
    });
  }
  /** Um pedido por vez para cada pessoa, na ordem: um `sair` nunca ultrapassa o `entrar` que veio antes dele. */
  private lines=new Map<string,Promise<unknown>>();
  private callVoice<T>(id:string,fn:(v:Voz)=>Promise<T>):Promise<T|undefined>{
    const next=(this.lines.get(id)??Promise.resolve()).then(async()=>{
      let timer:ReturnType<typeof setTimeout>|undefined;
      try{return await Promise.race([fn(this.env.VOZ!),new Promise<undefined>(r=>{timer=setTimeout(()=>{anota('voz-demorou');r(undefined);},VOICE_WAIT);})]);}
      catch(e){anota('voz-falha',{tipo:tipo(e)});return undefined;}finally{if(timer)clearTimeout(timer);}
    });
    this.lines.set(id,next);this.ctx.waitUntil(next.then(()=>{if(this.lines.get(id)===next)this.lines.delete(id);}));return next;
  }
  /** Sem o `sair`, a hora inteira contaria no teto do mês. */
  private dropVoice(id:string){
    const s=this.state;if(!s?.voice?.some(v=>v.id===id))return false;
    s.voice=s.voice.filter(v=>v.id!==id);if(this.env.VOZ)void this.callVoice(id,v=>v.sair({sala:this.ctx.id.toString(),membro:id}));return true;
  }
  /** Quem deixou de ser jogador sai da voz na hora; quem só caiu tem um tempinho para voltar. */
  private tidyVoice(){
    const s=this.state,now=Date.now();
    for(const v of s?.voice??[]){
      const m=s!.players.find(p=>p.id===v.id);if(m?.connected){v.gone=undefined;continue;}
      v.gone??=now;if(!m||now>=v.gone+VOICE_GRACE)this.dropVoice(v.id);
    }
  }
  private maxStake(){const n=this.state!.players.length;return n<3?7:n===3?5:3;}
  private host(){const s=this.state!;if(!s.creatorSeen)return;if(!this.members().some(m=>m.id===s.owner&&m.connected))s.owner=this.members().find(m=>m.connected)?.id??'';}
  private promote(){
    const s=this.state!;s.players=s.players.filter(p=>p.connected);s.spectators=s.spectators.filter(p=>p.connected);
    while(s.players.length<5&&s.spectators.length){const p=s.spectators.shift()!;p.ready=false;s.players.push(p);}
    this.host();
  }
  private validSnapshot(v:any):v is Snapshot{
    const s=this.state!,n=s.players.length,prev=s.snapshot,q=s.pending!;
    if(!record(v)||v.flight!==undefined||v.online!==true||v.help?.on!==false||v.seed!==s.seed||v.stake!==s.stake||v.players!==n||!Array.isArray(v.kit)||v.kit.length!==n||v.kit.some((k:any,i:number)=>k!==s.players[i].shooter)||!['order','play','end'].includes(v.phase)||!int(v.who,0,n-1))return false;
    if(v.ring?.x!==-1.2||v.ring?.z!==-185||v.ring?.radius!==32||!Array.isArray(v.marbles)||v.marbles.length!==n*s.stake||!Array.isArray(v.rest)||v.rest.length!==n||!Array.isArray(v.focus)||v.focus.length!==n||!Array.isArray(v.tired)||v.tired.length!==n)return false;
    if(v.help?.left!==3||v.help?.chance!==.7||v.help?.near!==3||v.help?.cap!==1||v.help?.steps!==450)return false;
    if(Object.keys(v).some(k=>!['seed','stake','ring','players','kit','online','help','phase','who','marbles','rest','focus','tired','turns','log','firm','late','behind','ids','tries','haul','random','departed','hitThisTurn'].includes(k)))return false;
    const pt=(o:any)=>record(o)&&finite(o.x)&&finite(o.z)&&Math.abs(o.x)<1000&&Math.abs(o.z)<1000;
    if(!int(v.random,0,0xffffffff)||!int(v.behind,-1,n-1)||!int(v.haul,0,100000)||typeof v.firm!=='boolean'||typeof v.late!=='boolean'||!Array.isArray(v.ids)||new Set(v.ids).size!==v.ids.length||v.ids.length>n+v.marbles.length||v.ids.some((i:any)=>!int(i,0,n+v.marbles.length-1))||!Array.isArray(v.tries)||v.tries.length>n||v.tries.some((t:any)=>t!==null&&(!finite(t)||t<0||t>1000))||!Array.isArray(v.hitThisTurn)||new Set(v.hitThisTurn).size!==v.hitThisTurn.length||v.hitThisTurn.some((i:any)=>!int(i,0,n-1)))return false;
    if(v.rest.some((o:any)=>o!==null&&!pt(o))||v.focus.some((f:any)=>!int(f,0,3))||v.tired.some((t:any)=>!finite(t)||t<0||t>1))return false;
    if(v.marbles.some((m:any,i:number)=>!pt(m)||m.id!==i||![1.1,1.5,2.25].includes(m.radius)||!['ring','bag'].includes(m.place)||!int(m.holder,0,n-1)||typeof m.won!=='boolean'||m.won!==(m.place==='bag')||prev&&m.radius!==prev.marbles[i].radius))return false;
    if(!Array.isArray(v.departed)||new Set(v.departed).size!==v.departed.length||v.departed.some((p:any)=>!int(p,0,n-1)||v.rest[p]!==null))return false;
    const expectedDeparted=[...(prev?.departed??[]),...(q.fact?.event==='leave'?[q.fact.player]:[])];
    if(JSON.stringify(v.departed)!==JSON.stringify(expectedDeparted))return false;
    if(!Array.isArray(v.turns)||new Set(v.turns).size!==v.turns.length||v.turns.some((p:any)=>!int(p,0,n-1)||v.departed.includes(p))||v.turns.length!==n-v.departed.length)return false;
    if(!Array.isArray(v.log)||v.log.length!==(prev?.log.length??0)+1||prev&&JSON.stringify(v.log.slice(0,-1))!==JSON.stringify(prev.log))return false;
    const tail=v.log.at(-1);if(q.fact){if(JSON.stringify(tail)!==JSON.stringify(q.fact))return false;}else {
      const shot=q.shot!,firm=shot.firm===true&&prev?.phase==='play'&&(prev.focus[q.player]??0)>=3;
      const limit=firm?1:1-.6*(prev?.tired[q.player]??0);
      if(!record(tail)||tail.angle!==Math.round(shot.angle*1e4)/1e4||tail.power!==Math.round(Math.min(shot.power,limit)*1e3)/1e3||tail.firm!==(firm?true:undefined)||tail.grip!==shot.grip||tail.up!==shot.up||tail.aid!==undefined)return false;
    }
    if(prev?.phase==='play'&&v.phase==='order'||q.fact?.event==='end'&&v.phase!=='end'||v.phase!=='end'&&!v.turns.includes(v.who))return false;
    if(v.phase==='end'&&q.fact?.event!=='end'&&v.turns.length>1&&v.marbles.some((m:any)=>m.place==='ring'))return false;
    if(v.phase==='play'&&(prev?.phase??'order')==='order'&&v.turns.some((p:number)=>v.tries[p]===undefined))return false;
    const gains=this.gains(v as unknown as Snapshot);return gains.reduce((a,d)=>a+d.delta,0)===0&&gains.every(g=>g.delta>=-s.stake);
  }
  private gains(v:Snapshot){
    const s=this.state!,score=s.players.map((_,p)=>v.marbles.filter(m=>m.place==='bag'&&m.holder===p).length),allowed=score.map((points,p)=>v.departed.includes(p)?-1:points);
    const top=Math.max(...allowed),winner=allowed.filter(x=>x===top).length===1?allowed.indexOf(top):-1;
    return s.players.map((p,i)=>({nick:p.nick,delta:score[i]+v.marbles.filter(m=>m.place==='ring'&&Math.floor(m.id/s.stake)===i).length-s.stake,win:i===winner&&!v.departed.includes(i)}));
  }
  private async consensus(force=false){
    const s=this.state!,q=s.pending;if(!q||q.accepted)return;
    const main=q.votes.find(v=>v.id===s.players[q.player]?.id),others=q.votes.filter(v=>v.id!==main?.id);
    const majority=others.find(v=>others.filter(x=>x.summary===v.summary).length>=2);
    const expected=s.players.filter((p,i)=>p.connected&&!s.snapshot?.departed.includes(i)).length;
    if(!force&&!majority&&q.votes.length<expected)return;
    const chosen=majority??main??q.votes[0];if(!chosen)return;
    // Celulares discordaram do resultado do teco: se aparecer sem ninguém trapaceando, a física difere entre aparelhos.
    if(q.votes.some(v=>v.summary!==chosen.summary)){s.correction++;anota('divergencia',{jogadores:s.players.length,votos:q.votes.length,maioria:!!majority});}
    q.accepted=chosen;s.snapshot=chosen.snapshot;s.turn=s.snapshot.who;
    q.openAt=Date.now()+SHOW;
    await this.persist();this.broadcast({type:'snapshot',seq:q.seq,snapshot:chosen.snapshot,summary:chosen.summary});await this.maybeOpen();
  }
  private async maybeOpen(force=false){
    const s=this.state!,q=s.pending;if(!q?.accepted)return;
    const live=this.members().filter(m=>m.connected);
    if(!force&&!live.every(m=>q.seen.includes(m.id)))return;
    s.pending=undefined;s.seq++;
    if(s.snapshot?.phase==='end'){await this.finish();return;}
    if(s.snapshot?.phase==='play'&&!s.gameDeadline)s.gameDeadline=Date.now()+GAME;
    const departed=s.snapshot?.departed??[],missed=s.players.findIndex((m,p)=>m.misses>=3&&!departed.includes(p));
    if(missed>=0){await this.fact({event:'leave',player:missed});return;}
    if(s.gameDeadline&&Date.now()>=s.gameDeadline){await this.fact({event:'end'});return;}
    s.deadline=Date.now()+TURN;await this.persist();this.stateAll();
  }
  private async fact(fact:Fact){
    const s=this.state!;if(s.pending)return;
    s.pending={seq:s.seq,player:s.turn,fact,at:Date.now(),fallback:Date.now()+FALLBACK,votes:[],seen:[]};s.deadline=undefined;
    await this.persist();this.broadcast({type:'fact',fact,seq:s.seq});
  }
  private async finish(){
    const s=this.state!;if(!s.snapshot||!s.matchId)return;
    s.finishing=true;await this.persist();
    const r=await this.desk('/settle',{matchId:s.matchId,gains:this.gains(s.snapshot)});
    if(!r.ok){
      // Reserva liberada pelo dono/expirada ou acerto recusado: não repetir eternamente nem anunciar vitória que não foi gravada.
      anota('acerto-recusado',{jogadores:s.players.length});
      await this.desk('/release',{matchId:s.matchId});
      s.finishing=false;s.pending=undefined;s.snapshot=undefined;s.phase='lobby';s.matchId=undefined;s.deadline=undefined;s.gameDeadline=undefined;s.players.forEach(p=>p.ready=false);
      this.promote();await this.persist();this.stateAll();this.broadcast({type:'error',error:'Não foi possível acertar os saquinhos. A partida não foi contabilizada.'});return;
    }
    for(const p of s.players){const next=r.profiles?.find((v:any)=>v.nick===p.nick);if(next){p.bag=next.marbles;p.wins=next.wins;}}
    s.finishing=false;s.phase='end';s.deadline=undefined;s.gameDeadline=undefined;this.host();await this.persist();this.stateAll();
  }
  private async expire(now:number){
    const s=this.state;if(!s||s.phase!=='play')return;
    if(s.finishing){await this.finish();return;}
    if(s.pending){
      const q=s.pending;
      if(q.openAt&&now>=q.openAt){await this.maybeOpen(true);return;}
      if(!q.accepted&&now>=q.fallback){
        // No independent device could recover this shot. Do not award unconfirmed money or wins.
        if(now-q.at>=30000||!this.members().some(p=>p.connected)){
          anota('jogada-perdida',{jogadores:s.players.length,conectados:s.players.filter(p=>p.connected).length});
          if(s.matchId)await this.desk('/release',{matchId:s.matchId});
          s.pending=undefined;s.snapshot=undefined;s.phase='lobby';s.matchId=undefined;s.deadline=undefined;s.gameDeadline=undefined;s.players.forEach(p=>p.ready=false);
          this.promote();await this.persist();this.stateAll();this.broadcast({type:'error',error:'Não conseguimos recuperar a última jogada. Os saquinhos não mudaram.'});return;
        }
        if(q.votes.length){await this.consensus(true);return;}
        q.fallback=now+FALLBACK;
        this.broadcast({type:'requestSnapshot',seq:q.seq});await this.persist();
      }
      return;
    }
    if(s.deadline&&now>=s.deadline){
      const p=s.players[s.turn];if(p){p.misses++;if(!p.connected||p.misses>=3){await this.fact({event:'leave',player:s.turn});return;}}
      await this.fact({event:'timeout',player:s.turn});return;
    }
    // The shot/timeout of the current turn remains permitted at zero. maybeOpen() ends afterward.
  }
  private async disconnected(ws:WebSocket){
    const s=this.state;if(!s)return;const a=this.session(ws);if(!a?.id)return;
    const m=this.members().find(m=>m.id===a.id);if(!m)return;
    m.connected=this.sockets(m.id).some(x=>x!==ws&&x.readyState===1);
    if(!m.connected&&s.phase!=='play'){m.ready=false;if(s.phase==='lobby')this.promote();this.host();}
    await this.persist();this.stateAll();
  }
  async webSocketClose(ws:WebSocket){await this.serial(()=>this.disconnected(ws));}
  async webSocketError(ws:WebSocket){await this.serial(()=>this.disconnected(ws));}
  alarm(){return this.serial(()=>this.alarmInside());}
  private async alarmInside(){
    const s=this.state;if(!s)return;
    const now=Date.now();for(const ws of this.ctx.getWebSockets()){const a=this.session(ws);if(a&&!a.id&&now>a.helloUntil)ws.close(1008,'tempo');}
    if(now>=s.activeAt+TTL){if(s.phase==='play'&&s.matchId)await this.desk('/release',{matchId:s.matchId});for(const ws of this.ctx.getWebSockets())ws.close(1000,'sala expirou');if(this.env.VOZ&&s.voice?.length)void this.callVoice('sala',v=>v.encerrar({sala:this.ctx.id.toString()}));this.state=undefined;await this.persist();return;}
    await this.expire(now);await this.persist();
  }
}
