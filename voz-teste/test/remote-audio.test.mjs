import test from "node:test";import assert from "node:assert/strict";import {RemoteAudio} from "../src/remote-audio.mjs";
const track=(id)=>({id,kind:"audio",readyState:"live",enabled:true,stop(){throw Error("SDK owns track")}});
const tick=()=>new Promise(r=>setImmediate(r));
function fixture(){let attached=[],fail=false;const playback=new RemoteAudio({create:()=>({paused:true,muted:false,play(){if(fail)return Promise.reject(Error("autoplay"));this.paused=false;return Promise.resolve()},pause(){this.paused=true},remove(){this.removed=true}}),attach:el=>attached.push(el),stream:t=>({track:t})});return {playback,attached,set fail(v){fail=v}};}
test("native playback without optional SDK manager: remote audio, local mute, replacement, leave",async()=>{
 const f=fixture(),a=track("first"),b=track("replacement");
 f.playback.sync([{id:"peer",audioEnabled:true,audioTrack:a}],new Set());await tick();
 assert.equal(f.playback.count,1);assert.equal(f.playback.playing,1);assert.equal(f.attached[0].srcObject.track,a);
 f.playback.sync([{id:"peer",audioEnabled:true,audioTrack:a}],new Set(["peer"]));assert.equal(f.playback.playing,0);assert.equal(a.enabled,true);
 f.playback.sync([{id:"peer",audioEnabled:true,audioTrack:b}],new Set());await tick();assert.equal(f.playback.playing,1);assert.equal(f.attached[0].srcObject.track,b);assert.equal(f.attached.length,1);
 f.playback.clear();assert.equal(f.playback.count,0);assert.equal(f.attached[0].srcObject,null);assert.equal(f.attached[0].removed,true);
});
test("autoplay rejection does not throw or remove participant; user gesture retries",async()=>{
 const f=fixture();f.fail=true;f.playback.sync([{id:"peer",audioEnabled:true,audioTrack:track("a")}],new Set());await tick();assert.equal(f.playback.blocked,true);assert.equal(f.playback.count,1);
 f.fail=false;f.playback.resume();await tick();assert.equal(f.playback.blocked,false);assert.equal(f.playback.playing,1);
});
