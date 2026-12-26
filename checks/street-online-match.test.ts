import assert from 'node:assert/strict';
import { test } from 'node:test';
import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import { Match, AID } from '../src/street/match.ts';
import { RING } from '../src/street/field.ts';
await RAPIER.init();
const finish = (m: Match) => { while (m.round?.running) m.round.step(); m.settle(); };
for (const n of [3,4,5]) {
 test(`rede: ${n} jogadores, retomada, perda de vez, saída e saldo`, () => {
  const m = new Match(23, 2, RING, n, AID, ['acinho','olho','leitosa','burcao','tradicional'], true);
  m.timeout();
  for (let i=1;i<n;i++) {
    m.replay({angle: .02*i,power:.48});
    for (let j=0;j<40;j++) m.round!.step();
    const copy = Match.load(JSON.parse(JSON.stringify(m.save())));
    assert.equal(copy.summary(),m.summary());
    finish(m); finish(copy);
    assert.deepEqual(copy.save(),m.save());
  }
  assert.equal(m.phase,'play'); assert.equal(m.turns.at(-1),0);
  const active=m.who; m.timeout(); assert.notEqual(m.who,active);
  const lost=m.who, won=m.marbles[0]; won.place='bag'; won.holder=lost; won.won=true;
  m.leave(lost); assert.equal(won.place,'ring'); assert.equal(m.rest[lost],null); assert.ok(!m.turns.includes(lost));
  while (m.turns.length>1) m.leave(m.turns.at(-1)!);
  assert.equal(m.phase,'end'); assert.equal(m.turns.length,1);
  assert.equal(m.marbles.length,n*2); assert.equal(Array.from({length:n},(_,p)=>m.gain(p)).reduce((a,b)=>a+b,0),0);
  assert.deepEqual(Match.load(m.save()).save(),m.save());
 });
}
test('o log reconstitui fatos, tecos e fechamento',()=>{
 const m=new Match(42,1,RING,5,AID,[],true);
 m.timeout(); m.leave(3); m.replay({angle:0,power:.5}); finish(m); m.close();
 const replay=new Match(42,1,RING,5,AID,[],true);
 for(const e of m.log){ replay.apply(e); if(replay.round)finish(replay); }
 assert.deepEqual(replay.save(),m.save());
});
test('a Mão Firme online zera apenas a barra do rival atingido',()=>{
 const m=new Match(3,3,RING,5,AID,[],true);
 m.phase='play'; let count=0;
 for(const marble of m.marbles) {
   if(count++>=2){marble.place='bag';marble.holder=1;marble.won=true;}
   else Object.assign(marble,{radius:1.5,x:RING.x+20,z:RING.z-20+count*5});
 }
 m.rest[0]={x:70,z:-60};m.rest[1]={x:70,z:-85};m.focus.fill(3);
 const r=m.replay({angle:0,power:.3});while(r.running)r.step();const o=m.settle();
 assert.ok(o.stolen>=2);
 assert.equal(m.focus[1],0);assert.deepEqual(m.focus.slice(2),[3,3,3]);
});
