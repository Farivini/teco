import type { Grip, Parcel } from './hand.ts';

/** Tela de abertura: a barra soma o peso do que já ficou pronto, e o texto diz o que ainda falta. */
const box = document.getElementById('loading')!, STEPS = { ground: [.3, 'Espalhando a terra…'], street: [.2, 'Levantando as casas…'], light: [.25, 'Acendendo o sol…'] } as const, CODE = .25;
type Step = keyof typeof STEPS;
const left = new Set(Object.keys(STEPS) as Step[]);
export function done(...steps: Step[]) {
  steps.forEach(s => left.delete(s)); const [next] = left;
  box.style.setProperty('--done', String(CODE + (Object.keys(STEPS) as Step[]).reduce((sum, s) => sum + (left.has(s) ? 0 : STEPS[s][0]), 0))); if (next && !box.dataset.result) box.querySelector('span')!.textContent = STEPS[next][1];
}
done();
/** Mostra o aviso com o botão de tentar de novo. O texto e o botão vêm de rua.html, que também avisa quando nem este código chegou. */
export const fail = (text: string) => (window as unknown as { tecoFail(text: string): void }).tecoFail(text);

type Hand = Pick<Parcel, 'grip' | 'parts'>;
/** As mãos esculpidas em segundo plano, uma por vez. `alive` falso manda montar aqui mesmo, em fatias. */
export function workshop(step: number) {
  const ready = new Map<Grip, Hand>(); const shop = { alive: true, /** Descansa enquanto a bolinha rola: no celular a oficina disputa o processador com o jogo. */ pause(on: boolean) { if (on !== paused) worker?.postMessage({ pause: paused = on }); }, has: (grip: Grip) => ready.has(grip), take(grip: Grip) { const h = ready.get(grip); ready.delete(grip); return h; } };
  let worker: Worker | undefined, paused = false;
  const quit = () => { shop.alive = false; };
  try {
    // No jogo publicado a própria página já abriu a oficina, antes de este código chegar (vite.config.ts)
    const early = (window as { tecoHands?: Worker & { got: Hand[]; broken?: boolean } }).tecoHands; let count = 0; worker = early ?? new Worker(new URL('./sculptor.ts', import.meta.url), { type: 'module' });
    const receive = (hand: Hand) => { ready.set(hand.grip, hand); count++; }; worker.onmessage = (e: MessageEvent<Hand>) => receive(e.data); worker.onerror = quit; worker.onmessageerror = quit;
    if (early) { early.got.splice(0).forEach(receive); if (early.broken) quit(); } else worker.postMessage({ step });
    // celular sem memória pode derrubar a oficina sem avisar
    setTimeout(() => { if (count < 3) quit(); }, 90_000); setTimeout(() => { if (!count) quit(); }, 30_000);
  } catch { quit(); }
  return shop;
}
