import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { allowed, network } from '../src/index.ts';
const local='http://localhost,http://127.0.0.1', live=/"ORIGENS": "([^"]*)"/.exec(readFileSync(new URL('../wrangler.jsonc',import.meta.url),'utf8'))![1];
test('origens: no ar só o endereço oficial; no computador, portas locais',()=>{
 assert.equal(allowed('https://teco.fariv.com.br',live),true);
 for(const origin of ['http://teco.fariv.com.br','https://fariv.com.br','https://teco.fariv.com.br.evil.test','https://teco.fariv.com.br/path','https://user@teco.fariv.com.br','https://teco-bice.vercel.app','https://teco-git-x-farivinis-projects.vercel.app','http://localhost:5173','http://127.0.0.1','null',''])assert.equal(allowed(origin,live),false,origin);
 for(const origin of ['http://localhost:5173','http://127.0.0.1:4173'])assert.equal(allowed(origin,local),true,origin);
 for(const origin of ['http://localhost.evil.test','https://localhost'])assert.equal(allowed(origin,local),false,origin);
});
test('rede: endereços da mesma casa contam como um só',()=>{
 assert.equal(network('203.0.113.9'),'203.0.113.9');assert.equal(network('::ffff:203.0.113.9'),'203.0.113.9');
 const same=['2001:db8:1:1::1','2001:db8:1:1::ffff','2001:0db8:0001:0001:aaaa:bbbb:cccc:dddd','2001:DB8:1:1:0:0:0:5'].map(network);assert.equal(new Set(same).size,1);
 assert.notEqual(network('2001:db8:1:2::1'),same[0]);assert.equal(network('2001:db8::1'),network('2001:db8:0:0:1::'));
});
