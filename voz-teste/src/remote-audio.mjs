// Standard browser audio playback, independent of optional SDK audio manager.
// The SDK owns incoming tracks. Never stop or disable them just to mute locally.
export class RemoteAudio {
  constructor({create=()=>document.createElement("audio"),attach=el=>document.body.append(el),stream=track=>new MediaStream([track])}={}){
    this.create=create;this.attach=attach;this.stream=stream;this.entries=new Map();this.blocked=false;
  }
  play(entry){
    if(entry.el.muted||!entry.el.paused||entry.pending)return;
    entry.pending=true;
    try{Promise.resolve(entry.el.play()).then(()=>{entry.pending=false;entry.blocked=false;this.refresh();},()=>{entry.pending=false;entry.blocked=true;this.refresh();});}
    catch{entry.pending=false;entry.blocked=true;this.refresh();}
  }
  refresh(){this.blocked=[...this.entries.values()].some(e=>e.blocked&&!e.el.muted);}
  sync(peers,muted){
    const wanted=new Set();
    for(const p of peers){
      const track=p.audioTrack;
      if(!p.audioEnabled||!track||track.kind!=="audio"||track.readyState!=="live")continue;
      wanted.add(p.id);let entry=this.entries.get(p.id);
      if(!entry){
        const el=this.create();el.autoplay=true;el.playsInline=true;el.hidden=true;
        el.setAttribute?.("playsinline","");this.attach(el);
        entry={el,track:null,pending:false,blocked:false};this.entries.set(p.id,entry);
      }
      const changed=entry.track!==track, wasMuted=entry.el.muted;
      entry.el.muted=muted.has(p.id);
      if(changed){entry.track=track;entry.el.srcObject=this.stream(track);entry.blocked=false;}
      if(changed||wasMuted&&!entry.el.muted)this.play(entry);
    }
    for(const [id,entry] of this.entries)if(!wanted.has(id)){this.detach(entry);this.entries.delete(id);}
    this.refresh();
  }
  resume(){for(const entry of this.entries.values())this.play(entry);}
  detach(entry){try{entry.el.pause();entry.el.srcObject=null;entry.el.remove();}catch{}}
  clear(){for(const entry of this.entries.values())this.detach(entry);this.entries.clear();this.blocked=false;}
  get count(){return this.entries.size;}
  get playing(){return [...this.entries.values()].filter(e=>!e.el.paused&&!e.el.muted).length;}
}
