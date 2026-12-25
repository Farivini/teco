import { defineConfig, type Plugin } from 'vite';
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
      if (!path.endsWith('rua.html')) return; const files = Object.keys(bundle ?? {}), wasm = files.find(f => f.endsWith('.wasm')), hands = files.find(f => /sculptor-.*\.js$/.test(f));
      if (!wasm || !hands) throw new Error('rua.html: não achei a física ou a oficina das mãos no build.');
      return [{ tag: 'link', attrs: { rel: 'preload', as: 'fetch', type: 'application/wasm', crossorigin: '', href: '/' + wasm }, injectTo: 'head' },
        { tag: 'script', children: `try{var tecoHands=new Worker('/${hands}',{type:'module'});tecoHands.got=[];tecoHands.onmessage=function(e){tecoHands.got.push(e.data)};tecoHands.onerror=function(){tecoHands.broken=true};tecoHands.postMessage({step:matchMedia('(pointer:coarse)').matches?.18:.14})}catch(e){}`, injectTo: 'head-prepend' }];
    } },
  };
}
export default defineConfig({
  plugins: [physicsApart()], worker: { format: 'es' },
  build: { rolldownOptions: { input: { main: 'index.html', hand: 'hand.html', rua: 'rua.html' } } },
});
