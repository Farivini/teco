/**
 * Traz as três mãos fora da linha principal: a tela não trava enquanto isso. No jogo publicado elas vêm prontas do build (`files`, só para celular);
 * sem arquivo, ou se ele falhar, esculpe aqui. Devolve uma mão por vez e para quando pedem.
 */
import { carving, parcel, type Grip } from './hand.ts';
import { loads, unpack, type Hands } from './packed.ts';

const post = self.postMessage.bind(self) as (message: unknown, transfer: Transferable[]) => void, breathe = () => new Promise(r => setTimeout(r, 0));
let paused = false, resume = () => {};
const rest = async () => { await breathe(); if (paused) await new Promise<void>(r => { resume = r; }); };
async function fetched(url: string): Promise<Hands> {
  const reply = await fetch(url); if (!reply.ok || !reply.body) throw new Error(`Mão: ${reply.status}`);
  return unpack(new Uint8Array(await new Response(reply.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()));
}
async function carved(grip: Grip, step: number): Promise<Hands> {
  const work = carving(grip, step); let next = work.next(), end = performance.now() + 80;
  while (!next.done) { next = work.next(); if (performance.now() > end) { await rest(); end = performance.now() + 80; } }
  return parcel(grip, next.value);
}
self.onmessage = async (e: MessageEvent<{ step?: number; files?: Partial<Record<Grip, string>>; pause?: boolean }>) => {
  const { step, files, pause } = e.data; if (pause !== undefined) { paused = pause; if (!paused) resume(); } if (!step) return;
  for (const grip of ['reto', 'volta', 'curva'] satisfies Grip[]) {
    const url = files?.[grip], { parts } = url ? await fetched(url).catch(() => carved(grip, step)) : await carved(grip, step); await rest();
    post({ grip, parts }, loads({ parts }));
  }
  self.close();
};
