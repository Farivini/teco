import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanNick, conquest, namesOf, NICK, recall, remember, STARTERS, type Profile } from '../src/street/profile.ts';
import { change } from '../src/street/purse.ts';
import { note, outfits, SHOOTERS, shooterOf, SUPREMAS } from '../src/street/shooters.ts';

test('nick: corta no limite, tira o invisível e não mexe no resto', () => {
  assert.equal(cleanNick('  Vini   da  Rua '), 'Vini da Rua'); assert.equal(cleanNick('a'.repeat(30)), 'a'.repeat(NICK)); assert.equal(cleanNick('<b>'), '<b>'); assert.equal(cleanNick(' \u202e\u200b\n\t'), ''); assert.equal(cleanNick(null), ''); assert.equal(cleanNick('João'), 'João');
  const family = '👨‍👩‍👧'; assert.equal(cleanNick(family.repeat(20)), family.repeat(NICK)); assert.ok(cleanNick('e' + '\u0301'.repeat(200)).length <= 4); assert.ok(cleanNick(`a${'\u200d👩'.repeat(300)}`).length <= NICK * 20);
  assert.equal(cleanNick('Vini ', false), 'Vini '); // enquanto digita, o espaço do fim fica
});
test('nomes: vazio vira Jogador 1 e 2, e dois iguais se distinguem', () => {
  const people = (a: string, b: string): Profile[] => [a, b].map(nick => ({ nick, shooter: 'tradicional' }));
  assert.deepEqual(namesOf(STARTERS), ['Jogador 1', 'Jogador 2']); assert.deepEqual(namesOf(people('Vini', 'vini')), ['Vini', 'vini 2']); assert.deepEqual(namesOf(people('Jogador 2', '')), ['Jogador 2', 'Jogador 2 2']);
});
test('última vez: guarda e devolve; lixo, falta de armazenamento e suprema trancada nunca passam', () => {
  const box = new Map<string, string>(), host = globalThis as { localStorage?: unknown }, before = Object.getOwnPropertyDescriptor(host, 'localStorage'), put = (v: unknown) => Object.defineProperty(host, 'localStorage', { value: v, configurable: true, writable: true });
  put({ getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v) }); assert.equal(recall(), null);
  const last = { stake: 4, people: [{ nick: 'Vini', shooter: 'burcao' as const }, { nick: '', shooter: 'olho' as const }] }; remember(last); assert.deepEqual(recall(), last);
  for (const bad of ['{', 'null', '[]', '{"stake":3}', '{"stake":99,"people":[{},{}]}', '{"stake":3,"people":[{}]}']) { box.set('teco.jogadores', bad); assert.equal(recall(), null, bad); }
  box.set('teco.jogadores', JSON.stringify({ stake: 3, people: [{ nick: 'x'.repeat(99), shooter: 'boitata' }, null] })); assert.deepEqual(recall(), { stake: 3, people: [{ nick: 'x'.repeat(NICK), shooter: 'tradicional' }, { nick: '', shooter: 'tradicional' }] });
  change('x'.repeat(NICK), 0, 3); assert.equal(recall()!.people[0].shooter, 'boitata'); // liberada por este nick, passa
  put({ getItem() { throw new Error('bloqueado'); }, setItem() { throw new Error('bloqueado'); } }); assert.equal(recall(), null); remember(last); if (before) Object.defineProperty(host, 'localStorage', before); else delete host.localStorage;
});
test('supremas: liberam com 3, 7 e 15 vitórias e na física são iguais à Tradicional', () => {
  assert.deepEqual(SUPREMAS.map(s => s.wins), [3, 7, 15]); for (const s of SUPREMAS) { assert.ok(!SHOOTERS.some(o => o.id === s.id)); assert.equal(note(s), 80); assert.deepEqual(s.body, shooterOf('tradicional').body); assert.equal(shooterOf(s.id), s); assert.doesNotMatch(s.phrase, /forte|melhor|comprar|ganhe|sorte/i); }
});
test('cores: legíveis no cartão escuro, e a mesma jogadeira nunca sai igual para os dois', () => {
  const light = (hex: string) => { const [r, g, b] = [1, 3, 5].map(i => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; }, contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
  for (const a of [...SHOOTERS, ...SUPREMAS]) { assert.equal(note(a), 80); for (const ink of [a.ink, a.spare.ink]) assert.ok(contrast(ink, '#2a241d') >= 4.5, `${a.id} ${ink}: ${contrast(ink, '#2a241d').toFixed(1)}`); const same = outfits([a.id, a.id]); assert.equal(same[0].look, a.look); assert.notEqual(same[1].ink, same[0].ink); assert.notDeepEqual(same[1].look, same[0].look); assert.equal(same[1].look.kind, a.look.kind); }
  assert.deepEqual(outfits(['olho', 'acinho']).map(o => o.ink), [shooterOf('olho').ink, shooterOf('acinho').ink]);
});

test('conquista online: avisa a suprema só na vitória que a liberou e conta quanto falta', () => {
  assert.deepEqual(conquest(0, false), { next: 'Faltam 3 vitórias online para você liberar a Boitatá.' }); assert.deepEqual(conquest(2, true), { next: 'Falta 1 vitória online para você liberar a Boitatá.' });
  assert.deepEqual(conquest(3, true), { freed: 'Boitatá', next: 'Faltam 4 vitórias online para você liberar a Boca da Noite.' }); assert.equal(conquest(3, false).freed, undefined); assert.equal(conquest(7, true).freed, 'Boca da Noite');
  assert.deepEqual(conquest(15, true), { freed: 'Trovoada' }); assert.deepEqual(conquest(40, true), {});
});
