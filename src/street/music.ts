/** O funk de um baile lá adiante. Compõe e sintetiza no worker; aqui só enfileira os blocos e abaixa a música na hora do teco. */
const KEY = 'teco.musica', AHEAD = 8, SHORT = 2, FADE = 1.2, PATIENCE = 15000;
let ac: AudioContext | undefined, out: GainNode, dip: GainNode, worker: Worker | undefined, wanted = true, audible = true, here = true, waiting = false, asked = 0, next = 0, fresh = true, busy = false, blocks = 0; const last = [0, 0];
try { wanted = localStorage.getItem(KEY) !== '0'; } catch { /* sem armazenamento */ }
const on = () => wanted && audible && here;
/** A semente da música é só dela; a partida tem o próprio sorteio, igual para todos. */
const semente = Math.floor(Math.random() * 2 ** 31);
/** Pede o próximo bloco só quando falta pouco para acabar o que já está na fila: parada, a música não gasta bateria. */
function pump() {
  // celular travado pode levar o worker junto: sem resposta, começa outro, em vez de esperar para sempre
  if (worker && waiting && on() && performance.now() - asked > PATIENCE) { worker.terminate(); waiting = false; hire(); }
  if (!ac || !worker || waiting || !on() || next - ac.currentTime > (busy ? SHORT : AHEAD)) return; waiting = true; asked = performance.now(); worker.postMessage({ semente });
}
function hire() { try { const w = worker = new Worker(new URL('./baile/worker.ts', import.meta.url), { type: 'module' }); w.onmessage = e => { if (worker === w) queue(e.data.l, e.data.r); }; w.onerror = e => { e.preventDefault(); w.terminate(); if (worker === w) worker = undefined; }; } catch { worker = undefined; } }
function queue(l: Float32Array<ArrayBuffer>, r: Float32Array<ArrayBuffer>) {
  waiting = false; if (!ac) return; const n = l.length, buffer = ac.createBuffer(2, n + 1, 24000);
  // cada bloco começa na última amostra do anterior e leva uma de sobra: na troca não fica degrau, mesmo em 44,1 kHz
  [l, r].forEach((c, i) => { const d = buffer.getChannelData(i); d[0] = last[i]; d.set(c, 1); last[i] = c[n - 1]; });
  const src = ac.createBufferSource(), late = next < ac.currentTime + .03; src.buffer = buffer; if (late) next = Math.ceil((ac.currentTime + .08) * ac.sampleRate) / ac.sampleRate;
  if (late) { const g = ac.createGain(); g.gain.setValueAtTime(0, next); g.gain.linearRampToValueAtTime(1, next + (fresh ? 4 : .4)); src.connect(g).connect(dip); fresh = false; } else src.connect(dip); // chega aos poucos, como se já estivesse tocando
  src.onended = () => { src.disconnect(); pump(); }; src.start(next, 0, n / 24000); next += n / 24000; blocks++; pump();
}
function level() { if (!ac) return; const t = ac.currentTime; out.gain.cancelScheduledValues(t); out.gain.setTargetAtTime(on() ? 1 : 0, t, on() ? FADE / 3 : .06); pump(); }
/** Liga na saída de som do jogo. Sem worker, o jogo segue sem música. */
export function start(context: AudioContext, target: AudioNode) {
  ac = context; out = ac.createGain(); dip = ac.createGain(); out.gain.value = on() ? 1 : 0; dip.connect(out).connect(target);
  hire(); pump();
}
/** Recua na hora do teco e volta devagar; armando o dedão, recua só um pouco. */
export function duck(deep: boolean) { if (!ac) return; const t = ac.currentTime, g = dip.gain; g.cancelScheduledValues(t); g.setTargetAtTime(deep ? .19 : .5, t, deep ? .04 : .22); g.setTargetAtTime(1, t + (deep ? 2.2 : 2.6), deep ? 1.7 : .9); }
/** Com a bolinha andando a banda não compõe, a não ser que a fila esteja no fim: no celular ela disputa o processador com o jogo. */
export function rest(on: boolean) { if (on === busy) return; busy = on; if (!on) pump(); }
/** Confere se a música não ficou para trás; de graça quando está tudo certo. */
export const nudge = () => pump();
export const mute = (silent: boolean) => { audible = !silent; level(); };
export const away = (hidden: boolean) => { here = !hidden; level(); };
export const playing = () => wanted;
export const toggle = () => { wanted = !wanted; try { localStorage.setItem(KEY, wanted ? '1' : '0'); } catch { /* sem armazenamento */ } level(); return wanted; };
export const state = () => ({ wanted, audible, here, level: ac ? out.gain.value : 0, blocks, failed: !!ac && !worker, ahead: ac ? next - ac.currentTime : 0, dip: ac ? dip.gain.value : 1, context: ac?.state });
