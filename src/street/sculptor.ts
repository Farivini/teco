/** Esculpe as três mãos fora da linha principal: a tela não trava enquanto isso. Recebe o passo da malha, devolve uma mão por vez e para quando pedem. */
import { carving, parcel, type Grip } from './hand.ts';

const post = self.postMessage.bind(self) as (message: unknown, transfer: Transferable[]) => void, breathe = () => new Promise(r => setTimeout(r, 0));
let paused = false, resume = () => {};
self.onmessage = async (e: MessageEvent<{ step?: number; pause?: boolean }>) => {
  const { step, pause } = e.data; if (pause !== undefined) { paused = pause; if (!paused) resume(); } if (!step) return;
  for (const grip of ['reto', 'volta', 'curva'] satisfies Grip[]) {
    const work = carving(grip, step); let next = work.next(), end = performance.now() + 80;
    while (!next.done) { next = work.next(); if (performance.now() > end) { await breathe(); if (paused) await new Promise<void>(r => { resume = r; }); end = performance.now() + 80; } }
    const { parts, loads } = parcel(grip, next.value); post({ grip, parts }, loads);
  }
  self.close();
};
