import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Sala} from '../src/sala.ts';
test('reserva solta pelo dono não deixa o encerramento em retry eterno',async()=>{
  const messages:unknown[]=[];const calls:string[]=[];
  const fake:any=Object.create(Sala.prototype);
  fake.state={snapshot:{marbles:[],departed:[]},matchId:'synthetic-match',players:[],phase:'play',pending:{},finishing:false};
  fake.gains=()=>[];
  fake.desk=async (path:string)=>{calls.push(path);return {ok:path==='/release'};};
  fake.promote=()=>{};fake.persist=async()=>{};fake.broadcast=(m:unknown)=>messages.push(m);fake.stateAll=()=>{};
  await fake.finish();
  assert.deepEqual(calls,['/settle','/release']);
  assert.equal(fake.state.finishing,false);assert.equal(fake.state.phase,'lobby');assert.equal(fake.state.snapshot,undefined);
  assert.match(JSON.stringify(messages),/não foi contabilizada/);
});
