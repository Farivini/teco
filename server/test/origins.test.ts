import test from 'node:test';
import assert from 'node:assert/strict';
import { allowed } from '../src/index.ts';
const list='https://teco-bice.vercel.app,https://teco-git-*-farivinis-projects.vercel.app,http://localhost,http://127.0.0.1';
test('origens: endereço inteiro, preview do projeto e portas locais',()=>{
 for(const origin of ['https://teco-bice.vercel.app','https://teco-git-codex-online-farivinis-projects.vercel.app','http://localhost:5173','http://127.0.0.1:4173'])assert.equal(allowed(origin,list),true,origin);
 for(const origin of ['https://teco-bice.vercel.app.evil.test','https://teco-git-ok-farivinis-projects.vercel.app.evil.test','https://evil.test/?https://teco-bice.vercel.app','http://localhost.evil.test','https://teco-bice.vercel.app/path','null','https://user@teco-bice.vercel.app'])assert.equal(allowed(origin,list),false,origin);
});
