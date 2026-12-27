import RealtimeKit from "@cloudflare/realtimekit";
import * as effects from "./game-sound.ts";
import {RemoteAudio} from "./remote-audio.mjs";
const $=id=>document.getElementById(id);
const status=t=>$("status").textContent=t;
const fmt=(n,unit="")=>Number.isFinite(n)?n.toFixed(1)+unit:"indisponível";
const mediaOK=()=>!!navigator.mediaDevices?.getUserMedia&&!!window.RTCPeerConnection;
let meeting=null, authToken="", deadline=0, busy=false, leaving=false, speaker="", speakerAt=0, stats={}, toneContext, tone;
let phase="idle", lastFailure="nenhum", lastSocket="não iniciado", lastMedia="não iniciado", lastRoomLeft="nenhum", mode="TURN", lastSdkCode="nenhum";
function sdkCode(e){
 const value=String(e?.code??"");
 return /^\d{4}$/.test(value)?value:null;
}
function safeSdkState(v){
 return typeof v==="string"&&/^[a-zA-Z_-]{1,40}$/.test(v)?v:"indisponível";
}
function rememberError(e){
 const code=sdkCode(e);if(code)lastSdkCode=code;
 if(phase!=="idle")lastFailure=phase+(code?" (SDK "+code+")":" ("+safeSdkState(e?.name||"erro")+")");
}
const remoteAudio=new RemoteAudio();
let muted=new Set(), lastStatsAt=0, networkStatus="sem conexão", reconnects=0, audioRecovery=0, latestMic="muted";
function device(){
 const u=navigator.userAgent;
 const os=/iPhone|iPad|iPod/.test(u)||(/Macintosh/.test(u)&&navigator.maxTouchPoints>1)?"iOS/iPadOS":/Android/.test(u)?"Android":/Windows/.test(u)?"Windows":/Macintosh/.test(u)?"macOS":"Outro";
 const re=/(SamsungBrowser|CriOS|FxiOS|EdgA?|Chrome|Firefox|Version)\/([\d.]+)/,m=u.match(re);
 return os+" · "+(m?(m[1]==="Version"?"Safari":m[1])+" "+m[2]:"Navegador interno/outro");
}
function report(){
 return ["TECO VOZ • piloto 3",device(),"Modo: "+mode,"Etapa: "+phase,"Última falha: "+lastFailure,"Código SDK: "+lastSdkCode,"Sinalização: "+lastSocket,"Mídia WebRTC: "+lastMedia,"Última saída: "+lastRoomLeft,"WebAudio (jogo): "+effects.audioState(),"WebAudio (tom): "+(toneContext?.state??"não iniciado"),"Microfone: "+latestMic,"Conexão: "+networkStatus,"Internet: "+(navigator.onLine?"online":"offline"),"Reconexões: "+reconnects,"Retomadas de áudio: "+audioRecovery,"Qualidade áudio: "+fmt(stats.score,"/10"),"Perda: "+fmt(stats.loss,"%"),"Jitter: "+fmt(stats.jitter," ms"),"RTT (ida e volta): "+fmt(stats.rtt," ms"),"Participantes: "+(meeting?.self?.roomJoined?(meeting.participants?.joined?.size??0)+1:0),"Faixas remotas: "+remoteAudio.count,"Faixas reproduzindo: "+remoteAudio.playing,"Reprodução bloqueada: "+(remoteAudio.blocked?"sim":"não"),"Microfone disponível: "+(mediaOK()?"sim":"não")].join("\n");
}
function showUnsupported(){
 status("Abra no Safari ou no Chrome.");$("copylink").hidden=false;
}
function resumeAudio(){
 effects.wake(); // wake() also tries interrupted, not just suspended
 if(toneContext&&toneContext.state!=="running"){audioRecovery++;void toneContext.resume().catch(()=>{});}
 // SDK audioPlayback is optional; standard HTMLAudioElement playback cannot terminate a call.
 try{if(meeting?.self?.roomJoined)remoteAudio.resume();}catch{}
}
async function copy(text){
 try{await navigator.clipboard.writeText(text);status("Copiado.");}catch{
   // A manual selection is still possible when clipboard permissions are blocked.
   const a=document.createElement("textarea");a.value=text;document.body.append(a);a.select();try{document.execCommand("copy");status("Copiado.");}catch{status("Selecione o relatório e copie manualmente.");}a.remove();
 }
}
async function api(path,data){
 const r=await fetch(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data),cache:"no-store",signal:AbortSignal.timeout(15000)});
 let b;try{b=await r.json();}catch{throw Error("Resposta inválida do piloto.");}
 if(!r.ok)throw Error(b.error||"Não foi possível conectar.");return b;
}
function collect({kind,score,scoreStats}){
 if(kind!=="audio")return;
 lastStatsAt=Date.now();stats={...stats,score,loss:scoreStats?.packetsLostPercentage,jitter:Number.isFinite(scoreStats?.jitter)?scoreStats.jitter*1000:undefined};
}
async function readRtt(){
 if(!meeting)return;
 try{let found;
  for(const producer of meeting.self.producers??[])if(producer.kind==="audio"){
    const values=await producer.getStats();
    for(const v of values.values())if(v.type==="remote-inbound-rtp"&&Number.isFinite(v.roundTripTime))found=v.roundTripTime*1000;
  }
  stats.rtt=found;
 }catch{}
}
function render(){try{renderUI();}catch(e){rememberError(e);}}
function renderUI(){
 $("diag").textContent=report();if(!meeting)return;
 const peers=[...meeting.participants.joined.values()];
 $("count").textContent=(peers.length+1)+" / 5";
 const mine=meeting.self;
 latestMic=mine.audioEnabled&&mine.audioTrack?.readyState==="live"&&!mine.audioTrack.muted?"live":"muted";
 $("mic").textContent=mine.audioEnabled?"Desligar microfone":"Ligar microfone";
 $("mic").setAttribute("aria-pressed",String(mine.audioEnabled));
 const end=Math.max(0,deadline-Date.now()),seconds=Math.ceil(end/1000);
 $("timer").textContent=String(Math.floor(seconds/60)).padStart(2,"0")+":"+String(seconds%60).padStart(2,"0");
 if(end<=0){void leave("Tempo de 15 minutos encerrado.");return;}
 // Update existing rows only when contents change; preserve touch/focus while stats tick.
 const items=[{p:mine,self:true},...peers.map(p=>({p,self:false}))];
 const wanted=new Set();
 for(const {p,self} of items){
   const id=p.id;wanted.add(id);
   let row=Array.from($("people").children).find(e=>e.dataset.peer===id);
   if(!row){row=document.createElement("li");row.dataset.peer=id;row.append(document.createElement("span"));if(!self){let button=document.createElement("button");button.type="button";button.addEventListener("click",()=>{if(muted.has(id))muted.delete(id);else muted.add(id);render();resumeAudio();});row.append(button);} $("people").append(row);}
   const talking=p.audioEnabled&&speaker===id&&Date.now()-speakerAt<1500;
   row.classList.toggle("speaking",talking);row.firstChild.textContent=(self?"Você":p.name)+(talking?" · falando":p.audioEnabled?" · mic ligado":" · mic desligado");
   if(!self){
      // Local mute only affects the native playback element.
      let button=row.lastChild;button.textContent=muted.has(id)?"Ouvir":"Silenciar";button.setAttribute("aria-pressed",String(muted.has(id)));
   }
 }
 for(const row of Array.from($("people").children))if(!wanted.has(row.dataset.peer)){row.remove();}
 remoteAudio.sync(peers,muted);
 $("unlockAudio").hidden=!remoteAudio.blocked;
 if(Date.now()-lastStatsAt>15000){stats.loss=undefined;stats.jitter=undefined;stats.score=undefined;}
}
async function leave(reason="Você saiu da voz."){
 if(leaving)return;leaving=true;const current=meeting, token=authToken;meeting=null;authToken="";deadline=0;
 try{if(current){if(current.self.audioEnabled)await current.self.disableAudio().catch(()=>{});await Promise.race([current.leave(),new Promise(resolve=>setTimeout(resolve,3000))]);}}catch{}
 if(token)try{await api("/api/leave",{authToken:token});}catch{}
 $("call").hidden=true;$("join").hidden=false;$("people").replaceChildren();muted.clear();remoteAudio.clear();$("unlockAudio").hidden=true;stats={};latestMic="muted";networkStatus="sem conexão";
 $("enter").disabled=false;status(reason);leaving=false;render();
}
$("join").addEventListener("submit",async e=>{
 e.preventDefault();if(busy||meeting)return;if(!mediaOK()){showUnsupported();return;}
 busy=true;$("enter").disabled=true;mode=$("relay").value==="turn"?"TURN":"Automática";phase="token";lastFailure="nenhum";lastSdkCode="nenhum";lastRoomLeft="nenhum";lastSocket="não iniciado";lastMedia="não iniciado";resumeAudio();status("Autenticando…");render();
 try{
   const b=await api("/api/join",{nick:$("nick").value,pin:$("pin").value});$("pin").value="";
   authToken=b.authToken;deadline=b.expiresAt;
   phase="sdk-init";status("Preparando a voz…");meeting=await RealtimeKit.init({authToken,defaults:{audio:false,video:false,autoSwitchAudioDevice:true},overrides:{forceRelay:mode==="TURN"},onError:rememberError});
   const m=meeting;
   m.self.on("roomJoined",({reconnected})=>{if(reconnected)reconnects++;phase="joined";networkStatus="conectado";status("Na voz • microfone inicialmente desligado.");render();resumeAudio();});
   m.self.on("roomLeft",({state}={})=>{lastRoomLeft=safeSdkState(state);if(meeting===m&&phase==="joined")void leave("Conexão encerrada ("+lastRoomLeft+"). Entre novamente se precisar.");});
   m.self.on("audioUpdate",render);
   m.self.on("mediaPermissionError",({kind})=>{if(kind==="audio")showUnsupported();});
   m.self.on("mediaScoreUpdate",collect);
   m.participants.on("activeSpeaker",({peerId})=>{speaker=peerId;speakerAt=Date.now();render();});
   m.participants.on("mediaScoreUpdate",collect);
   m.participants.joined.on("participantJoined",render);m.participants.joined.on("participantLeft",render);m.participants.joined.on("audioUpdate",render);
   m.meta.on("socketConnectionUpdate",s=>{lastSocket=safeSdkState(s.state);networkStatus=lastSocket;status(s.state==="reconnecting"?"Reconectando…":"Voz: "+lastSocket);render();});
   m.meta.on("mediaConnectionUpdate",({transport,state})=>{lastMedia=safeSdkState(transport)+": "+safeSdkState(state);networkStatus="mídia "+safeSdkState(state);render();});
   phase="join-media";status("Conectando o canal de voz…");render();await m.join();if(meeting!==m)return;phase="joined";
   if(m.self.audioEnabled)try{await m.self.disableAudio();}catch(e){rememberError(e);status("Confira se o microfone está desligado.");}
   $("join").hidden=true;$("call").hidden=false;networkStatus="conectado";status("Você entrou ouvindo. Ligue o microfone quando quiser.");render();resumeAudio();
 }catch(e){
   rememberError(e);if(meeting?.self?.roomJoined){phase="joined";$("join").hidden=true;$("call").hidden=false;networkStatus="conectado";status("Conectado. Se não ouvir, toque para liberar o áudio.");render();return;}phase="failed";
   const known=e instanceof Error&&/PIN incorreto|Sala cheia|Muitas tentativas|Limite total|Piloto ainda|apelido|Não foi possível|Pedido inválido/.test(e.message)?e.message:null;
   const safe=known??(lastSdkCode==="0014"?"Falha de mídia (0014). Tente o outro modo de conexão e copie o relatório.":lastSdkCode!=="nenhum"?"Falha do SDK ("+lastSdkCode+"). Copie o relatório.":"Falha em "+lastFailure+". Copie o relatório.");
   await leave(safe);
 }
 finally{busy=false;if(!meeting)$("enter").disabled=false;}
});
$("mic").onclick=async()=>{if(!meeting)return;const m=meeting;$("mic").disabled=true;try{resumeAudio();if(m.self.audioEnabled)await m.self.disableAudio();else await m.self.enableAudio();if(!m.self.audioEnabled&&m.self.audioTrack?.readyState!=="live"){status("Microfone desligado.");}render();}catch{showUnsupported();}finally{$("mic").disabled=false;}};
$("leave").onclick=()=>{phase="left";void leave();};
$("unlockAudio").onclick=()=>{remoteAudio.resume();render();};
$("sound").onclick=()=>{resumeAudio();effects.flick(.5);setTimeout(()=>effects.glass(1.8),140);setTimeout(()=>effects.dirt(1.5),350);};
$("music").onclick=async()=>{resumeAudio();try{if(tone){tone.stop();tone=null;$("music").setAttribute("aria-pressed","false");return;}toneContext??=new AudioContext();await toneContext.resume();tone=toneContext.createOscillator();const g=toneContext.createGain();tone.type="sine";tone.frequency.value=220;g.gain.value=.025;tone.connect(g).connect(toneContext.destination);tone.start();$("music").setAttribute("aria-pressed","true");}catch{status("Áudio do navegador indisponível.");}};
$("copy").onclick=()=>copy(report());$("copylink").onclick=()=>copy(location.origin+"/");
document.addEventListener("pointerdown",resumeAudio,{passive:true});
document.addEventListener("visibilitychange",()=>{if(!document.hidden){resumeAudio();render();}});
window.addEventListener("online",()=>{networkStatus="rede voltou; aguardando SDK";resumeAudio();render();});
window.addEventListener("offline",()=>{networkStatus="offline";render();});
window.addEventListener("pagehide",()=>{if(authToken){navigator.sendBeacon("/api/leave",new Blob([JSON.stringify({authToken})],{type:"application/json"}));}});
setInterval(render,500);setInterval(()=>void readRtt(),4000);
if(!mediaOK())showUnsupported();
render();
