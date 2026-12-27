import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { DAILY, Portaria } from '../src/portaria.ts';

// Real SQLite semantics in-process. Wrangler integration exercises the actual DO runtime separately.
function fixture(dono?: string) {
  const db = new DatabaseSync(':memory:'); db.exec('PRAGMA foreign_keys = ON');
  const sql = { exec(statement: string, ...args: (string | number | null)[]) {
    const prepared = db.prepare(statement);
    const read = /^SELECT\b/i.test(statement);
    const result = read ? prepared.all(...args) : (prepared.run(...args), []);
    return { toArray: () => result, one: () => result[0] };
  } };
  const ctx = { storage: { sql, transactionSync<T>(run: () => T) { db.exec('BEGIN'); try { const val = run(); db.exec('COMMIT'); return val; } catch (e) { db.exec('ROLLBACK'); throw e; } } } };
  const portaria = new Portaria(ctx as unknown as DurableObjectState, { DONO: dono });
  const call = async (route: string, body: unknown) => portaria.fetch(new Request('http://internal/' + route,{method:'POST',body:JSON.stringify(body)})).then(res => res.json()) as Promise<any>;
  return { call, close: () => db.close(), db };
}
const key = 'abcdefgh0123456789-secret-generated-for-test';
const newKey = 'changed-secret-generated-for-test';
const person = (nick: string) => ({ nick,key,shooter:'tradicional' });
test('nick ownership, transfer only once, owner authorization, winner unlock', async t => {
  const f = fixture('owner-test-value'); t.after(f.close);
  const a = await f.call('claim', person('Alice')); assert.deepEqual(a.profile,{nick:'Alice',marbles:5,wins:0});
  assert.equal((await f.call('claim',{...person('ALICE'),key:newKey})).ok,false);
  const transfer = await f.call('transfer',person('alice')); assert.match(transfer.code,/^[A-Z2-9]{8}$/);
  assert.equal((await f.call('transfer',{nick:'Alice',key:newKey,code:transfer.code})).ok,true);
  assert.equal((await f.call('profile',person('Alice'))).ok,false);
  assert.equal((await f.call('transfer',{nick:'Alice',key,code:transfer.code})).ok,false);
  assert.equal((await f.call('admin',{key:'wrong',action:'list'})).ok,false);
  assert.equal((await f.call('admin',{key:'owner-test-value',action:'adjust',nick:'Alice',delta:5})).profiles[0].marbles,10);
  assert.equal((await f.call('admin',{key:'owner-test-value',action:'all+5'})).profiles[0].marbles,15);
});
test('quota, reserve stake limits, busy nicks and one-time balanced settlement', async t => {
  const f = fixture(); t.after(f.close);
  for(let i=0;i<12;i++) assert.equal((await f.call('claim',person('Nick'+i))).ok,true);
  for(let i=0;i<5;i++) assert.equal((await f.call('reserve',{matchId:'GAME000'+i,profiles:[person('Nick'+i*2),person('Nick'+(i*2+1))],stake:7})).stake,5);
  assert.equal((await f.call('reserve',{matchId:'GAME1001',profiles:[person('Nick10'),person('Nick11')],stake:1})).ok,false);
  assert.equal((await f.call('settle',{matchId:'GAME0000',gains:[{nick:'Nick0',delta:2,win:true},{nick:'Nick1',delta:-1,win:false}]})).ok,false);
  assert.equal((await f.call('settle',{matchId:'GAME0000',gains:[{nick:'Nick0',delta:6,win:true},{nick:'Nick1',delta:-6,win:false}]})).ok,false);
  const gains=[{nick:'Nick0',delta:5,win:true},{nick:'Nick1',delta:-5,win:false}];
  const paid = await f.call('settle',{matchId:'GAME0000',gains}); assert.equal(paid.ok,true); assert.deepEqual(paid.profiles,[{nick:'Nick0',marbles:10,wins:1},{nick:'Nick1',marbles:0,wins:0}]);
  assert.equal((await f.call('settle',{matchId:'GAME0000',gains})).duplicate,true);
  assert.equal((await f.call('profile',person('Nick0'))).profile.marbles,10);
  const friendly = await f.call('reserve',{matchId:'GAME0006',profiles:[person('Nick0'),person('Nick1')],stake:7});
  assert.equal(friendly.friendly,true); assert.equal(friendly.stake,1);
  assert.equal((await f.call('settle',{matchId:'GAME0006',gains:[{nick:'Nick0',delta:-1,win:false},{nick:'Nick1',delta:1,win:true}]})).ok,true);
  assert.equal((await f.call('profile',person('Nick1'))).profile.marbles,0);
  assert.equal((await f.call('reserve',{matchId:'GAME0007',profiles:[person('Nick2'),person('Nick10')],stake:1})).ok,false);
  for(let i=1;i<5;i++) await f.call('release',{matchId:'GAME000'+i});
  const five = await f.call('reserve',{matchId:'GAME5PPL',profiles:[0,2,3,4,5].map(i=>person('Nick'+i)),stake:7});
  assert.equal(five.stake,3);
});
test('day refill and expiry, cosmetic supremas need server wins', async t => {
  const f = fixture('test-owner-key'); t.after(f.close);
  for (const n of ['A','B']) await f.call('claim',person(n));
  assert.equal((await f.call('reserve',{matchId:'UNLOCK01',profiles:[{...person('A'),shooter:'boitata'},person('B')],stake:1})).ok,false);
  await f.call('admin',{key:'test-owner-key',action:'adjust',nick:'A',delta:-5});
  f.db.exec("UPDATE profiles SET empty = '2000-01-01' WHERE nick = 'A'");
  assert.equal((await f.call('profile',person('A'))).profile.marbles,5);
  await f.call('reserve',{matchId:'EXPIRED01',profiles:[person('A'),person('B')],stake:1});
  f.db.exec("UPDATE matches SET expires=0 WHERE id='EXPIRED01'");
  assert.equal((await f.call('reserve',{matchId:'EXPIRED02',profiles:[person('A'),person('B')],stake:1})).ok,true);
  assert.equal((await f.call('settle',{matchId:'EXPIRED01',gains:[{nick:'A',delta:1,win:true},{nick:'B',delta:-1,win:false}]})).ok,false);
});

test('persistent room rate limits per hashed client', async t => {
  const f = fixture(); t.after(f.close);
  const a = {clientId:'a'.repeat(64)}, b={clientId:'b'.repeat(64)};
  for (let i=0;i<10;i++) assert.equal((await f.call('room-permit',a)).ok,true);
  assert.equal((await f.call('room-permit',a)).ok,false);
  assert.equal((await f.call('room-permit',b)).ok,true);
  for (let i=0;i<60;i++) assert.equal((await f.call('room-attempt',a)).ok,true);
  assert.equal((await f.call('room-attempt',a)).ok,false);
  assert.equal((await f.call('room-attempt',b)).ok,true);
});

test('dono devolve o nick por código; chave errada só tranca quem errou; chave curta não abre', async t => {
  const f = fixture('owner-test-value'); t.after(f.close); await f.call('claim', person('Bia'));
  for (let i = 0; i < 30; i++) assert.equal((await f.call('admin',{key:'owner-test-value',action:'adjust',nick:'Bia',delta:1,clientId:'dono'})).ok, true);
  const given = await f.call('admin',{key:'owner-test-value',action:'code',nick:'bia',clientId:'dono'}); assert.match(given.code,/^[A-Z2-9]{8}$/);
  const moved = await f.call('transfer',{nick:'Bia',key:newKey,code:given.code}); assert.deepEqual(moved.profile,{nick:'Bia',marbles:35,wins:0});
  assert.equal((await f.call('profile',person('Bia'))).ok,false);
  for (let i = 0; i < 10; i++) assert.equal((await f.call('admin',{key:'errada',action:'list',clientId:'outro'})).ok,false);
  assert.match((await f.call('admin',{key:'owner-test-value',action:'list',clientId:'outro'})).error,/dez minutos/);
  assert.equal((await f.call('admin',{key:'owner-test-value',action:'list',clientId:'dono'})).ok,true);
  const short = fixture('curta'); t.after(short.close); assert.equal((await short.call('admin',{key:'curta',action:'list'})).ok,false);
});

test('teto diário segura nick e sala novos, mas quem já joga continua entrando', async t => {
  const f = fixture(); t.after(f.close); const id = (n: number) => n.toString(16).padStart(64,'0');
  for (let i=0;i<DAILY.nicksPerClient;i++) assert.equal((await f.call('claim',{...person('P'+i),clientId:id(1)})).ok,true);
  assert.match((await f.call('claim',{...person('Mais'),clientId:id(1)})).error,/amanhã/); assert.equal((await f.call('claim',{...person('P0'),clientId:id(1)})).ok,true);
  for (let i=DAILY.nicksPerClient;i<DAILY.nicks;i++) assert.equal((await f.call('claim',{...person('P'+i),clientId:id(2+Math.floor(i/20))})).ok,true);
  assert.match((await f.call('claim',{...person('Outro'),clientId:id(999)})).error,/amanhã/); assert.equal((await f.call('claim',person('P7'))).ok,true);
  for (let i=0;i<DAILY.rooms;i++) assert.equal((await f.call('room-permit',{clientId:id(1000+Math.floor(i/10))})).ok,true);
  assert.match((await f.call('room-permit',{clientId:id(5000)})).error,/amanhã/);
  f.db.exec('UPDATE rate_limits SET until = 0'); assert.equal((await f.call('claim',{...person('Outro'),clientId:id(1)})).ok,true); assert.equal((await f.call('room-permit',{clientId:id(5000)})).ok,true);
});
test('faxina apaga partidas velhas já acertadas e guarda as recentes', async t => {
  const f = fixture(); t.after(f.close); for (const n of ['A','B']) await f.call('claim',person(n));
  for (const matchId of ['VELHA001','NOVA0001']) { await f.call('reserve',{matchId,profiles:[person('A'),person('B')],stake:1}); await f.call('settle',{matchId,gains:[{nick:'A',delta:0,win:false},{nick:'B',delta:0,win:false}]}); }
  f.db.exec("UPDATE matches SET expires = 0 WHERE id = 'VELHA001'"); const now = Date.now; Date.now = () => now() + 700_000; t.after(() => { Date.now = now; });
  await f.call('profile',person('A')); assert.deepEqual(f.db.prepare('SELECT id FROM matches').all().map((r: any) => r.id),['NOVA0001']);
});
