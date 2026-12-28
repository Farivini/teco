import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { carving, parcel } from './src/street/hand.ts';
import { pack } from './src/street/packed.ts';
/** Malha da mão no celular, igual à de `main.ts`. No computador ela é mais fina e continua sendo esculpida na hora, que lá é rápido. */
const GRAIN = .18;
/**
 * O Rapier traz a física embutida como texto dentro do JavaScript. No build ela sai como arquivo próprio, com os mesmos bytes:
 * fica 35% menor na rede, o navegador compila enquanto baixa e o resto do jogo começa sem esperar por ela.
 */
function physicsApart(): Plugin {
  return {
    name: 'fisica-separada', apply: 'build', enforce: 'pre',
    transform: { filter: { id: /rapier3d-deterministic-compat[\\/]dist[\\/]rapier\.mjs$/ }, handler(code) {
      let found = 0; const out = code.replace(/\w+\.toByteArray\("AGFzb[\w+/=]+"\)\.buffer/, () => { found++; return 'physicsUrl'; });
      if (!found) this.error('O Rapier mudou de formato: a física não foi encontrada dentro dele.'); return { code: `import physicsUrl from './rapier_wasm3d_bg.wasm?url';${out}`, map: null };
    } },
    // o navegador pede a física e as mãos junto com a página, e não só depois de ler o código
    transformIndexHtml: { order: 'post', handler(_, { bundle, path }) {
      if (!path.endsWith('rua.html')) return; const files = Object.keys(bundle ?? {}), wasm = files.find(f => f.endsWith('.wasm')), hands = files.find(f => /sculptor-.*\.js$/.test(f)), ready = Object.fromEntries((['reto', 'volta', 'curva'] as const).map(g => [g, '/' + files.find(f => f.includes(`mao-${g}-`))]));
      if (!wasm || !hands || Object.values(ready).includes('/undefined')) throw new Error('rua.html: não achei a física ou a oficina das mãos no build.');
      return [{ tag: 'link', attrs: { rel: 'preload', as: 'fetch', type: 'application/wasm', crossorigin: '', href: '/' + wasm }, injectTo: 'head' },
        { tag: 'script', children: `try{var tecoHands=new Worker('/${hands}',{type:'module'});tecoHands.got=[];tecoHands.onmessage=function(e){tecoHands.got.push(e.data)};tecoHands.onerror=function(){tecoHands.broken=true};tecoHands.postMessage(matchMedia('(pointer:coarse)').matches?{step:${GRAIN},files:${JSON.stringify(ready)}}:{step:.14})}catch(e){}`, injectTo: 'head-prepend' }];
    } },
  };
}
/** Esculpe as três mãos uma vez, no build, e guarda em arquivo já comprimido. */
function handsReady(): Plugin {
  return {
    name: 'maos-prontas', apply: 'build',
    buildStart() { for (const grip of ['reto', 'volta', 'curva'] as const) { const work = carving(grip, GRAIN); let next = work.next(); while (!next.done) next = work.next(); this.emitFile({ type: 'asset', name: `mao-${grip}.bin`, source: gzipSync(pack(parcel(grip, next.value)), { level: 9 }) }); } },
  };
}
/** Só roda código que saiu deste build e só fala com o próprio site, com o servidor das salas e com a voz da Cloudflare. Entra na página já com a conta de cada script dela. `worker-src blob:` é do SDK de voz, que cria um relógio assim. */
function guard(): Plugin {
  let sala = '';
  return {
    name: 'guarda', apply: 'build', configResolved(c) { const u = c.env.VITE_SALA_URL as string | undefined; if (u) { const o = new URL(u).origin; sala = ` ${o} ${o.replace(/^http/, 'ws')} https://api.realtime.cloudflare.com wss://api.realtime.cloudflare.com`; } },
    transformIndexHtml: { order: 'post', handler(html) {
      if (/\son\w+=/.test(html.replace(/<script[\s\S]*?<\/script>/g, ''))) throw new Error('Código solto em atributo (onclick=…) não roda com a guarda ligada.');
      const own = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => ` 'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`).join('');
      const policy = `default-src 'self'; script-src 'self' 'wasm-unsafe-eval'${own}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'${sala}; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'`;
      return [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' }];
    } },
  };
}
const revision = createHash('sha256');
for(const path of ['src/street/exact.ts','src/street/match.ts','src/street/round.ts','src/street/field.ts','src/street/nerve.ts','src/street/shooters.ts','src/street/view.ts','package-lock.json']) revision.update(readFileSync(path));
export default defineConfig({
  define: { __TECO_VERSION__: JSON.stringify(revision.digest('hex').slice(0,24)) },
  plugins: [physicsApart(), handsReady(), guard()], worker: { format: 'es' },
  build: { rolldownOptions: { input: { main: 'index.html', hand: 'hand.html', rua: 'rua.html' } } },
});
