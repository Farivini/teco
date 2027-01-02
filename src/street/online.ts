import './online.css';
import { cleanNick, conquest, type Profile } from './profile.ts';
import { SHOOTERS, SUPREMAS, type ShooterId } from './shooters.ts';
import { VERSION } from './version.ts';
import type { Snapshot, Shot, Fact } from './match.ts';
import { createVoice, type VoiceMessage } from './voz.ts';

export type Member = { id:string; nick:string; shooter:ShooterId; bag:number; wins:number; ready:boolean; connected:boolean };
export type RoomState = {
  code:string; version:string; phase:'lobby'|'play'|'end'; owner:string; players:Member[];
  spectators: Member[] | number; stake:number; matchId?:string; seed?:number; snapshot?:Snapshot;
  turn?:number; seq?:number; deadline?:number; gameDeadline?:number; friendly?:boolean;
  chat?:{nick:string;text:string;at:number}[]; me?:string;
  corrections?:number; serverNow?:number; voice?:{id:string;lugar:number}[];
  pending?:{type?:'shot'|'fact';seq:number;player:number;shot?:Shot;fact?:Fact;accepted?:boolean};
};
export type ServerMessage = {type:'state'; state:RoomState;me:string} |
  {type:'error';error?:string;message?:string;code?:string} |
  {type:'shot';shot:Shot;seq:number;player:number} |
  {type:'snapshot';snapshot:Snapshot;seq:number;summary?:string; [name:string]:unknown} |
  {type:'requestSnapshot';seq:number} |
  {type:'fact';fact:Fact;seq:number;[name:string]:unknown} | VoiceMessage;
type PurseView = {marbles:number;wins:number};
type Callbacks = {
  ready:()=>boolean; start:(state:RoomState)=>void; event:(message:ServerMessage)=>void; exit:()=>void;
  pick?:(initial:Profile, purse:PurseView)=>Promise<Profile|null>;
};
type Identity = Profile & {key:string};
const ROOT = (import.meta.env.VITE_SALA_URL || '').trim().replace(/\/+$/, '');
const SESSION = 'teco.online.room', DEVICE = 'teco.online.device', RELOAD = 'teco.online.upgrade';
const validCode = (value:string) => /^[A-Z0-9]{8}$/.test(value);
const el = <K extends keyof HTMLElementTagNameMap>(tag:K, cls='', text='') => {
  const out=document.createElement(tag); if(cls)out.className=cls; out.textContent=text; return out;
};
const button=(text:string,fn:()=>void, cls='')=>{const b=el('button',cls,text);b.type='button';b.onclick=fn;return b;};
function store(key:string, value:string) {try{localStorage.setItem(key,value);}catch{/* storage may be disabled */}}
function get(key:string) {try{return localStorage.getItem(key);}catch{return null;}}
function deviceKey() {
  const prior=get(DEVICE); if(prior && /^[a-f0-9]{64}$/.test(prior))return prior;
  const key=Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('');
  store(DEVICE,key);return key;
}
type Answer = {ok?:boolean;error?:string;message?:string;code?:string;profile?:Partial<Member>&{marbles?:number};bag?:number;wins?:number;profiles?:Member[];nicks?:Member[];[k:string]:unknown};
async function request(path:string,data:object,admin?:string):Promise<Answer>{
  const ctl=new AbortController(), timeout=setTimeout(()=>ctl.abort(),10000);
  try{
    const res=await fetch(ROOT+path,{method:'POST',headers:{'Content-Type':'application/json',...(admin?{Authorization:'Bearer '+admin}:{})},body:JSON.stringify(data),signal:ctl.signal});
    const a=await res.json() as Answer;
    if (!res.ok || a.ok===false) throw Error(a.error||a.message||'O servidor não aceitou o pedido.');
    return a;
  } finally{clearTimeout(timeout);}
}
const issue=(e:unknown)=>e instanceof Error?(/Failed to fetch|Load failed|NetworkError|aborted/i.test(e.message)?'Não deu para falar com o servidor. Confira a internet.':e.message):'Não deu para continuar.';

export function createOnline(callbacks:Callbacks){
  const root=el('section','online-layer');root.hidden=true;root.setAttribute('aria-label','Jogo online');
  const panel=el('div','online-panel'), heading=el('h1'), status=el('p','online-status'), body=el('div','online-body');
  status.setAttribute('role','status');status.setAttribute('aria-live','polite');root.append(panel);panel.append(heading,status,body);document.body.append(root);
  let socket:WebSocket|undefined, state:RoomState|undefined, identity:Identity|undefined, me:string|undefined, code='', retry=0, retryTimer=0, handshakeTimer=0, generation=0, stopped=true, adminKey='';
  let lobbyParts:{players:HTMLElement;chat:HTMLElement;stake:HTMLSelectElement;ready:HTMLButtonElement;start:HTMLButtonElement;note:HTMLElement;again:HTMLButtonElement;result:HTMLElement} | undefined;
  let playingId='', pendingId='', readyTimer=0, heartbeat=0, pongTimer=0, elsewhere=false;
  const voice=createVoice(message=>{if(socket?.readyState!==WebSocket.OPEN)return false;socket.send(JSON.stringify(message));return true;});
  const notice=(text:string)=>{status.textContent=text;};
  let toast=el('p','online-toast');toast.hidden=true;document.body.append(toast);
  const warn=(text:string)=>{notice(text);toast.textContent=text;toast.hidden=!root.hidden;};
  const reset=(title:string,text='')=>{heading.textContent=title;body.replaceChildren();body.classList.remove('lobby');lobbyParts=undefined;notice(text);toast.hidden=true;root.hidden=false;};
  const back=()=>button('Voltar',()=>{close();callbacks.exit();});
  const send=(message:object)=>{
    if(elsewhere)return;
    if(socket?.readyState!==WebSocket.OPEN){warn('Sem conexão com a sala. Tentando voltar…');return;}
    socket.send(JSON.stringify(message));
  };
  /** O endereço guarda a sala: recarregar, ou o celular fechar a aba enquanto a pessoa manda o link, volta para ela. */
  function address(room:string){try{const url=new URL(location.href);if(room)url.searchParams.set('sala',room);else url.searchParams.delete('sala');history.replaceState(null,'',url.href);}catch{/* endereço fixo: só não volta sozinho */}}
  function clearTimers(){clearTimeout(retryTimer);clearTimeout(handshakeTimer);clearTimeout(readyTimer);clearTimeout(pongTimer);clearInterval(heartbeat);retryTimer=handshakeTimer=readyTimer=pongTimer=heartbeat=0;}
  function close(){
    voice.update();stopped=true;generation++;clearTimers();if(socket?.readyState===WebSocket.OPEN)try{socket.send(JSON.stringify({type:'leave'}));}catch{/* closed */}
    socket?.close();socket=undefined;state=undefined;me=undefined;lobbyParts=undefined;playingId='';pendingId='';code='';address('');if(!elsewhere)remember();elsewhere=false;adminKey='';root.hidden=true;toast.hidden=true;
  }
  function remember(){if(identity)store(SESSION,JSON.stringify({code,nick:identity.nick,shooter:identity.shooter}));}
  function reloadOnce(mark:string){
    try{if(sessionStorage.getItem(RELOAD)===mark)return false;sessionStorage.setItem(RELOAD,mark);}catch{return false;}
    remember();const url=new URL(location.href);if(code)url.searchParams.set('sala',code);location.replace(url.href);return true;
  }
  function lost(ver?:string){
    if(stopped || retryTimer)return;
    warn('Conexão perdida. Tentando voltar à sala…');
    if(!navigator.onLine)retry=Math.min(retry+1,5);
    if(retry>=7&&reloadOnce('connection:'+code))return;
    retryTimer=window.setTimeout(()=>{retryTimer=0;connect();}, Math.min(15000,500*2**Math.min(retry++,5)));
    if(ver)warn(ver);
  }
  /** A sala ficou com a conexão mais nova desta pessoa. Voltar sozinha derrubaria a outra, que voltaria e derrubaria esta, sem fim. */
  function replaced(moved:boolean){
    elsewhere=stopped=true;voice.update();clearTimers();
    reset(moved?'Seu nick foi para outro celular':'Jogo aberto em outro lugar',moved?'Agora é lá que você joga.':'Você abriu esta sala em outra aba ou janela. Só uma vale por vez.');
    if(!moved)body.append(button('Jogar aqui',()=>{elsewhere=stopped=false;retry=0;reset('Sala '+code,'Voltando para a sala…');body.append(back());connect();},'main'));
    body.append(back());
  }
  function versionMismatch(v:string){
    stopped=true;voice.update();clearTimers();socket?.close();reset('Tem versão nova','Atualize o jogo para entrar nesta sala.');
    if(!reloadOnce('version:'+code+':'+v))body.append(el('p','','A sala usa uma versão diferente. Peça um novo link ou volte depois.'),back());
  }
  function begin(s:RoomState){
    const id=s.matchId||String(s.seed);
    if(!callbacks.ready()){
      if(pendingId!==id){pendingId=id;reset('Preparando a partida','Aguarde a física e a mão terminarem de carregar.');}
      clearTimeout(readyTimer);readyTimer=window.setTimeout(()=>{if(state?.phase==='play')begin(state);},150);return;
    }
    pendingId='';root.hidden=true;toast.hidden=true;lobbyParts=undefined;
    if(playingId!==id){playingId=id;callbacks.start(s);}
  }
  function receive(m:ServerMessage){
    if(m.type==='voice'){voice.answer(m);return;}
    if(m.type==='state'){
      if(!m.state || !Array.isArray(m.state.players))return;
      if(m.state.version&&m.state.version!==VERSION){versionMismatch(m.state.version);return;}
      me=m.me||me;state={...m.state,me};m={...m,state};remember();retry=0;clearTimeout(handshakeTimer);notice('');toast.hidden=true;
      if(state.phase==='play')begin(state);
      else{playingId='';pendingId='';renderLobby();}
      voice.update(state,me);
    }else if(m.type==='error'){
      const error=m.error||m.message||'Pedido recusado.';
      if(m.code==='version'||/versão nova|versao nova|version/i.test(error)){versionMismatch(error);return;}
      if(!state||m.code==='missing'){stopped=true;clearTimers();socket?.close();code='';address('');remember();state=undefined;voice.update();callbacks.exit();reset(m.code==='missing'?'Sala não encontrada':'Não entrou na sala',error);body.append(back());return;}
      warn(error);
    }
    callbacks.event(m);
  }
  function probe(){
    if(stopped||document.hidden||socket?.readyState!==WebSocket.OPEN)return;
    const ws=socket; clearTimeout(pongTimer);
    try{ws.send('ping');pongTimer=window.setTimeout(()=>{if(socket===ws){ws.close();}},5000);}catch{ws.close();}
  }
  function connect(){
    if(stopped||!identity||!code)return;
    const own=generation;socket?.close();socket=undefined;
    const url=new URL(ROOT+'/room/'+encodeURIComponent(code));url.protocol=url.protocol==='https:'?'wss:':'ws:';
    let ws:WebSocket;
    try{ws=new WebSocket(url);socket=ws;}catch{lost();return;}
    clearTimeout(handshakeTimer);handshakeTimer=window.setTimeout(()=>{if(generation===own&&socket===ws){ws.close();socket=undefined;lost();}},12000);
    ws.onopen=()=>{if(generation!==own||socket!==ws)return;notice('Entrando na sala…');send({type:'hello',...identity,version:VERSION});clearInterval(heartbeat);heartbeat=window.setInterval(probe,15000);};
    ws.onmessage=(e)=>{if(generation!==own||socket!==ws)return;if(e.data==='pong'){clearTimeout(pongTimer);return;}let m:ServerMessage;try{m=JSON.parse(String(e.data));}catch{return;}if(m&&typeof m.type==='string')receive(m);};
    ws.onclose=e=>{if(generation!==own||socket!==ws)return;clearTimeout(handshakeTimer);clearTimeout(pongTimer);clearInterval(heartbeat);socket=undefined;if(e.reason==='reconectado'||e.reason==='nick transferido')replaced(e.reason!=='reconectado');else lost();};
    ws.onerror=()=>{if(socket===ws)warn('Conexão com a sala falhou.');};
  }
  function makeLobby(){
    reset('Sala '+code,'');
    const controls=el('div','online-controls'), share=button('Mandar link',async()=>{
      const link=new URL('rua.html',location.href);link.searchParams.set('sala',code);
      if(navigator.share)try{await navigator.share({title:'Teco',url:link.href});return;}catch{/* copy instead */}
      await copy(link.href);
    });
    const copyLink=button('Copiar link',async()=>{const link=new URL('rua.html',location.href);link.searchParams.set('sala',code);await copy(link.href);});
    controls.append(share,copyLink,button('Sair da sala',()=>{close();callbacks.exit();}));
    const result=el('div','online-result'), players=el('ul','online-players'), note=el('p','online-note');
    const wager=el('div','online-controls'), label=el('label','','Aposta de cada um '), stake=el('select');stake.setAttribute('aria-label','Aposta de cada um');label.append(stake);stake.onchange=()=>send({type:'stake',stake:Number(stake.value)});
    const ready=button('Estou pronto',()=>{if(!callbacks.ready()){notice('Aguarde a física e a mão carregarem.');return;}const p=state?.players.find(p=>p.id===me);send({type:'ready',ready:!p?.ready});},'main');
    const start=button('Começar',()=>{if(callbacks.ready())send({type:'start'});else notice('Aguarde o jogo carregar.');},'main');
    const again=button('Jogar de novo',()=>send({type:'again'}),'main');wager.append(label,ready,start,again);
    body.classList.add('lobby');const chatSection=el('section','online-chat'), chat=el('div','online-messages');chat.setAttribute('role','log');chat.setAttribute('aria-label','Mensagens da sala');
    const form=el('form','online-chat-form'), text=el('input');text.type='text';text.placeholder='Mensagem…';text.setAttribute('aria-label','Mensagem do chat');text.maxLength=200;text.autocomplete='off';text.enterKeyHint='send';
    const submit=el('button','','Enviar');submit.type='submit';form.append(text,submit);
    form.onsubmit=e=>{e.preventDefault();const value=text.value.trim();if(!value||socket?.readyState!==WebSocket.OPEN)return;send({type:'chat',text:value});text.value='';};
    text.onkeydown=e=>e.stopPropagation();
    chatSection.append(el('h2','','Chat da sala'),chat,form);body.append(controls,result,wager,players,voice.view,note,chatSection);
    body.append(button('Gerar código para outro celular',async()=>{if(!identity)return;try{const a=await request('/transfer',{nick:identity.nick,key:identity.key});const c=String(a.code??'');if(!c)throw Error('O servidor não devolveu o código.');notice('Código: '+c+' (10 minutos).');}catch(e){notice(issue(e));}}));
    lobbyParts={players,chat,stake,ready,start,note,again,result};
  }
  async function copy(value:string){try{await navigator.clipboard.writeText(value);notice('Link copiado.');}catch{notice('Copie este link: '+value);}}
  function renderLobby(){
    const s=state;if(!s)return;if(!lobbyParts)makeLobby();
    root.hidden=false;const parts=lobbyParts!;
    const selected=parts.stake.value;
    parts.players.replaceChildren(...s.players.map(p=>{const li=el('li');li.append(el('strong','online-nick',p.nick+(p.id===s.owner?' ★':'')),el('span','',String(p.bag)+' no saquinho · '+p.wins+' vitórias'),el('span','',([...SHOOTERS,...SUPREMAS].find(c=>c.id===p.shooter)?.name??p.shooter)+' · '+(!p.connected?'Desconectado':p.ready?'Pronto':'Aguardando')));return li;}));
    const spec=Array.isArray(s.spectators)?s.spectators.length:s.spectators||0;
    parts.note.textContent=(spec?spec+' assistindo. ':'')+'Saquinhos online ficam no servidor, separados do mesmo celular.'+(s.players.some(p=>!p.bag)?' Com alguém zerado, vale amistoso de uma burquinha por pessoa.':'');
    const cap=s.players.length<=2?7:s.players.length===3?5:3;
    const max=Math.max(1,Math.min(cap,...s.players.map(p=>Number(p.bag)||0)));
    if(parts.stake.options.length!==max)parts.stake.replaceChildren(...Array.from({length:max},(_,i)=>{const o=el('option','',String(i+1));o.value=String(i+1);return o;}));
    parts.stake.value=String(s.stake||selected||1);parts.stake.disabled=me!==s.owner||s.phase!=='lobby';
    const mine=s.players.find(p=>p.id===me);
    parts.ready.textContent=mine?.ready?'Cancelar pronto':'Estou pronto';
    parts.ready.hidden=!mine||s.phase!=='lobby';parts.ready.disabled=!callbacks.ready();
    parts.start.hidden=me!==s.owner||s.phase!=='lobby';parts.start.disabled=!callbacks.ready()||s.players.length<2||!s.players.every(p=>p.ready&&p.connected);
    parts.again.hidden=s.phase!=='end'||me!==s.owner;
    parts.result.replaceChildren();
    if(s.phase==='end'){
      const snap=s.snapshot, totals=s.players.map((_,i)=>snap?.marbles.filter(m=>m.place==='bag'&&m.holder===i).length??0), active=totals.map((v,i)=>snap?.departed.includes(i)?-1:v), high=Math.max(...active), winners=active.flatMap((v,i)=>v===high&&v>=0?[s.players[i].nick]:[]);
      parts.result.append(el('h2','',winners.length===1?winners[0]+' ganhou!':'Empate!'),...s.players.map((p,i)=>el('p','',p.nick+': '+totals[i]+' na partida · saquinho '+p.bag)));
      if(s.friendly)parts.result.append(el('p','','Amistoso: saquinhos e vitórias não mudaram.'));
      else{
        const champion=winners.length===1?s.players.find(p=>p.nick===winners[0]):undefined, freed=champion&&conquest(champion.wins,true).freed, next=mine&&conquest(mine.wins,false).next;
        if(freed)parts.result.append(el('p','online-prize',champion!.nick+' liberou a suprema '+freed+'!'));
        if(next)parts.result.append(el('p','',next));
      }
    }
    const scrolled=parts.chat.scrollHeight-parts.chat.scrollTop-parts.chat.clientHeight<60;
    parts.chat.replaceChildren(...(s.chat||[]).slice(-50).map(c=>{const line=el('p');line.append(el('b','',c.nick+': '),document.createTextNode(c.text));return line;}));
    if(scrolled)parts.chat.scrollTop=parts.chat.scrollHeight;
    if(!callbacks.ready()){clearTimeout(readyTimer);readyTimer=window.setTimeout(()=>{if(state?.phase!=='play')renderLobby();},250);}
  }
  function pickSimple(profile:Profile,purse:PurseView):Promise<Profile|null>{
    reset('Escolher jogadeira','Saquinho: '+purse.marbles+' · Vitórias: '+purse.wins);
    return new Promise(resolve=>{
      const cards=el('div','online-deck');
      for(const card of [...SHOOTERS,...SUPREMAS]){
        const b=button(card.name,()=>resolve({...profile,shooter:card.id}));b.disabled=(card.wins??0)>purse.wins;b.append(el('small','',b.disabled?'Libera com '+card.wins+' vitórias':card.phrase));cards.append(b);
      }
      body.append(cards,button('Voltar',()=>resolve(null)));
    });
  }
  function open(mode:'create'|'join',roomCode=''){
    if(!stopped)close();stopped=elsewhere=false;generation++;state=undefined;retry=0;playingId='';
    if(!ROOT){stopped=true;reset('Jogo online','O servidor online ainda não foi configurado. Você pode jogar no mesmo celular.');body.append(back());return;}
    if(!navigator.onLine){stopped=true;reset('Jogo online','Sem internet. Você ainda pode jogar no mesmo celular.');body.append(back());return;}
    const saved=get(SESSION);let previous:Partial<Identity>&{code?:string}={};try{previous=JSON.parse(saved||'{}')||{};}catch{/* ignore */}
    reset(mode==='create'?'Criar sala':'Entrar na sala','Escolha seu nick. O saquinho online é separado do local.');
    const form=el('form','online-form'), nick=el('input');nick.required=true;nick.placeholder='Seu nick';nick.value=previous.nick||'';nick.setAttribute('aria-label','Nick');nick.maxLength=80;nick.autocomplete='off';
    const room=el('input');room.placeholder='Código da sala';room.value=roomCode.toUpperCase();room.setAttribute('aria-label','Código da sala');room.maxLength=8;room.autocapitalize='characters';room.required=true;
    const transfer=el('input');transfer.placeholder='Código de troca (opcional)';transfer.setAttribute('aria-label','Código de troca de celular');transfer.autocomplete='off';
    const go=el('button','main','Continuar');go.type='submit';form.append(nick,...(mode==='join'?[room]:[]),transfer,go);
    form.onkeydown=e=>e.stopPropagation();
    form.onsubmit=async e=>{
      e.preventDefault();const n=cleanNick(nick.value);if(!n){notice('Escolha um nick.');return;}
      const target=room.value.trim().toUpperCase();if(mode==='join'&&!validCode(target)){notice('O código precisa ter 8 letras ou números.');return;}
      go.disabled=true;notice('Conferindo nick…');const at=generation;
      try{
        const key=deviceKey();
        if(transfer.value.trim())await request('/transfer',{nick:n,key,code:transfer.value.trim()});
        const a=await request('/profile',{nick:n,key});
        if(at!==generation)return;
        const p=a.profile??a,purse={marbles:Number(p.bag??p.marbles??5),wins:Number(p.wins??0)};
        const profile:Profile={nick:String(p.nick??n),shooter:previous.shooter||'tradicional'};
        root.hidden=!!callbacks.pick;
        const chosen=await (callbacks.pick?callbacks.pick(profile,purse):pickSimple(profile,purse));if(at!==generation)return;
        if(!chosen){close();callbacks.exit();return;}
        // A change inside the picker must be checked too, including the new owner's unlocks.
        const chosenNick=cleanNick(chosen.nick)||profile.nick;
        const checked=chosenNick===profile.nick?{profile:{nick:profile.nick,marbles:purse.marbles,wins:purse.wins}}:await request('/profile',{nick:chosenNick,key});
        if(at!==generation)return;
        const own=checked.profile??{};
        const card=[...SHOOTERS,...SUPREMAS].find(c=>c.id===chosen.shooter);
        if(!card||(card.wins??0)>Number(own.wins??0))throw Error('Esta jogadeira ainda não foi liberada para o nick escolhido.');
        identity={nick:String(own.nick??chosenNick),shooter:chosen.shooter,key};
        if(mode==='create'){const made=await request('/create',{...identity,version:VERSION});if(at!==generation)return;code=String(made.code||'').toUpperCase();if(!validCode(code))throw Error('Código de sala inválido.');}
        else code=target;
        remember();address(code);reset('Sala '+code,'Conectando…');body.append(back());connect();
      }catch(err){if(at!==generation)return;root.hidden=false;reset(mode==='create'?'Criar sala':'Entrar na sala',issue(err));body.append(form,back());go.disabled=false;}
    };
    body.append(form,back());
    // Reopen a previous room without prompting after a reload, only when the shared link matches.
    if(mode==='join' && roomCode && previous.code===roomCode.toUpperCase() && previous.nick && previous.shooter && get(DEVICE)){
      identity={nick:previous.nick,shooter:previous.shooter,key:deviceKey()};code=roomCode.toUpperCase();
      reset('Sala '+code,'Voltando para a sala…');body.append(back());connect();
    }
  }
  function owner(){
    close();reset('Dono','Informe a chave de administração. Nada fica gravado neste aparelho.');
    if(!ROOT){notice('O servidor não está configurado.');body.append(back());return;}
    const key=el('input');key.type='password';key.autocomplete='off';key.placeholder='Chave do dono';key.setAttribute('aria-label','Chave do dono');
    const form=el('form','online-form'), go=el('button','main','Entrar');go.type='submit';form.append(key,go);
    const update=async(action='list',nick?:string,delta?:number)=>{
      try{
        const a=await request('/admin',{action,nick,delta},adminKey);
        reset('Saquinhos online','Somente o servidor guarda os valores.');
        const list=(a.profiles??a.nicks??[]) as (Member&{marbles?:number;name?:string})[];
        body.append(button('+5 para todos',()=>{void update('all+5');},'main'));
        const players=el('ul','online-players');
        for(const p of list){const name=String(p.nick||p.name||''),li=el('li');li.append(el('strong','online-nick',name),el('span','',String(p.bag??p.marbles??0)+' · '+p.wins+' vitórias'),button('+1',()=>{void update('adjust',name,1);}),button('−1',()=>{void update('adjust',name,-1);}),button('Destravar',()=>{if(confirm('Cancelar a partida em que '+name+' está? Ninguém ganha nem perde.'))void update('unlock',name);}),button('Código',async()=>{try{const r=await request('/admin',{action:'code',nick:name},adminKey);notice('Código de '+name+' para entrar em outro celular: '+r.code+' (10 minutos).');panel.scrollTop=root.scrollTop=0;}catch(e){notice(issue(e));}}));players.append(li);}
        body.append(players,button('Sair',()=>{adminKey='';close();callbacks.exit();}));
      }catch(e){notice(issue(e));}
    };
    form.onsubmit=e=>{e.preventDefault();adminKey=key.value;key.value='';void update();};body.append(form,back());
  }
  // Mobile Safari/Chromium can shrink only the visual viewport when the chat keyboard opens.
  const fitKeyboard=()=>{
    const v=window.visualViewport;if(!v)return;
    root.style.top=v.offsetTop+'px';root.style.left=v.offsetLeft+'px';
    root.style.width=v.width+'px';root.style.height=v.height+'px';
    const active=document.activeElement;
    if(!root.hidden&&active instanceof HTMLInputElement&&root.contains(active))active.scrollIntoView({block:'nearest',inline:'nearest'});
  };
  window.visualViewport?.addEventListener('resize',fitKeyboard);
  window.visualViewport?.addEventListener('scroll',fitKeyboard);
  addEventListener('online',()=>{if(!stopped&&!socket){clearTimeout(retryTimer);retryTimer=0;connect();}});
  addEventListener('visibilitychange',()=>{if(!document.hidden&&!stopped&&code){if(socket?.readyState===WebSocket.OPEN)probe();else{clearTimeout(retryTimer);retryTimer=0;connect();}}});
  return {enabled:!!ROOT,open,owner,send,close,room:()=>state,me:()=>me,active:()=>!stopped};
}
