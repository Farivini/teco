import {test} from "node:test";
import assert from "node:assert/strict";
import {Piloto} from "../src/room.mjs";
const env={RTK_API_TOKEN:"local-test-api-key-000000",VOZ_PIN:"local-test-pin",RTK_ACCOUNT_ID:"0".repeat(32),RTK_APP_ID:"0".repeat(36),RTK_MEETING_ID:"1".repeat(36)};
function fixture(){
 let data,alarm,created=0,deletes=[],calls=[];
 const storage={get:async()=>structuredClone(data),put:async(_,x)=>{data=structuredClone(x)},setAlarm:async x=>{alarm=x},deleteAlarm:async()=>{alarm=undefined}};
 global.fetch=async(url,opt)=>{
  calls.push([new URL(url).pathname,opt.method]);
  assert.equal(opt.headers.Authorization,"Bearer "+env.RTK_API_TOKEN);
  if(url.endsWith("/active-session"))return Response.json({success:true,data:{id:"session"}});
  if(url.endsWith("/active-session/kick"))return Response.json({success:true,data:{}});
  if(opt.method==="DELETE"){deletes.push(url);return Response.json({success:true,data:{}});}
  if(url.endsWith("/participants")&&opt.method==="POST"){let b=JSON.parse(opt.body);assert.equal(b.preset_name,"teco_voice");assert.ok(new Date(b.token.expires_on)>new Date());return Response.json({success:true,data:{id:"p"+(++created),token:"participant-token-"+created}});}
  throw Error("Unexpected API request");
 };
 const room=new Piloto({storage},env);
 const post=(path,b,ip="192.0.2.1")=>room.fetch(new Request("https://test.example"+path,{method:"POST",headers:{"CF-Connecting-IP":ip,"Content-Type":"application/json"},body:JSON.stringify(b)}));
 const join=(nick="Player",pin=env.VOZ_PIN,ip)=>post("/api/join",{nick,pin},ip);
 return {room,post,join,get data(){return data},get alarm(){return alarm},get created(){return created},deletes,calls,expire(){for(const s of data.slots)s.expires=0}};
}
test("worker refuses without PIN/API credentials",async()=>{
 const f=fixture();f.room.env={};assert.equal((await f.join()).status,503);
});
test("Wrong PIN, 5 concurrent joins, sixth blocked, leave releases only rightful seat",async()=>{
 const f=fixture();assert.equal((await f.join("A","bad")).status,401);
 const responses=await Promise.all(Array.from({length:6},(_,i)=>f.join("Player"+i)));
 assert.deepEqual(responses.map(x=>x.status),[200,200,200,200,200,409]);
 assert.equal(f.created,5);const b=await responses[0].json();assert.deepEqual(Object.keys(b),["authToken","expiresAt"]);assert.ok(f.alarm>Date.now());
 assert.equal((await f.post("/api/leave",{authToken:"forged"})).status,200);assert.equal(f.data.slots.length,5);
 assert.equal((await f.post("/api/leave",{authToken:b.authToken})).status,200);assert.equal(f.data.slots.length,4);assert.equal(f.deletes.length,1);
 assert.equal((await f.join("Replacement")).status,200);
 assert.equal(JSON.stringify(f.data).includes(b.authToken),false);
 assert.equal(JSON.stringify(f.data).includes("192.0.2.1"),false);
});
test("rate limiting per IP",async()=>{
 let f=fixture();for(let i=0;i<12;i++)assert.equal((await f.join("A","wrong")).status,401);
 assert.equal((await f.join()).status,429);assert.equal((await f.join("Other",env.VOZ_PIN,"192.0.2.2")).status,200);
});
test("server alarm expires and kicks all even if client disappears",async()=>{
 const f=fixture();await f.join();await f.join();f.expire();await f.room.alarm();assert.equal(f.data.slots.length,0);assert.equal(f.deletes.length,2);assert.equal(f.calls.filter(x=>x[0].endsWith("/active-session/kick")).length,2);assert.equal(f.alarm,undefined);
});
test("failed cleanup does not allow over-capacity",async()=>{
 const f=fixture();await Promise.all(Array.from({length:5},()=>f.join()));f.expire();global.fetch=async()=>Response.json({success:false},{status:503});await f.room.alarm();assert.equal(f.data.slots.length,5);assert.ok(f.alarm>Date.now());assert.equal((await f.join()).status,409);
});
