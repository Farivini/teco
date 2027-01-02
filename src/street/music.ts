/** O funk de um baile lá adiante. O arquivo já vem com a distância e o murmúrio (`reference/trilha/prepara.ts`); aqui só dá voltas e abaixa na hora do teco. */
import file from './musica.mp3?url';
/** VOLUME é o ajuste de "mais alto ou mais baixo". A volta começa em FROM e dura LOOP segundos, conta exata em 44,1 e 48 kHz. */
const KEY = 'teco.musica', VOLUME = .4, FROM = .15, LOOP = 11151 / 300, FADE = 1.2, RETRY = 8000;
let ac: AudioContext | undefined, out: GainNode, dip: GainNode, wanted = true, audible = true, here = true, song: AudioBuffer | undefined, loading = false, tried = -RETRY;
try { wanted = localStorage.getItem(KEY) !== '0'; } catch { /* sem armazenamento */ }
const on = () => wanted && audible && here;
/** Baixa só depois do primeiro toque, e só para quem quer música. Falhou a internet: tenta de novo mais tarde. */
async function load() {
  if (!ac || song || loading || !on() || performance.now() - tried < RETRY) return; loading = true; tried = performance.now();
  try {
    const answer = await fetch(file); if (!answer.ok) throw Error(String(answer.status)); song = await ac.decodeAudioData(await answer.arrayBuffer());
    // entra num ponto qualquer, aos poucos, como se já estivesse tocando
    const src = ac.createBufferSource(), fade = ac.createGain(), t = ac.currentTime; src.buffer = song; src.loop = true; src.loopStart = FROM; src.loopEnd = FROM + LOOP; fade.gain.setValueAtTime(0, t); fade.gain.linearRampToValueAtTime(VOLUME, t + 3); src.connect(fade).connect(dip); src.start(0, FROM + Math.random() * LOOP);
  } catch { /* o jogo segue sem música */ } finally { loading = false; }
}
function level() { if (!ac) return; const t = ac.currentTime; out.gain.cancelScheduledValues(t); out.gain.setTargetAtTime(on() ? 1 : 0, t, on() ? FADE / 3 : .06); void load(); }
/** Liga na saída de som do jogo. */
export function start(context: AudioContext, target: AudioNode) { ac = context; out = ac.createGain(); dip = ac.createGain(); out.gain.value = on() ? 1 : 0; dip.connect(out).connect(target); void load(); }
/** Recua na hora do teco e volta devagar; armando o dedão, recua só um pouco. */
export function duck(deep: boolean) { if (!ac) return; const t = ac.currentTime, g = dip.gain; g.cancelScheduledValues(t); g.setTargetAtTime(deep ? .19 : .5, t, deep ? .04 : .22); g.setTargetAtTime(1, t + (deep ? 2.2 : 2.6), deep ? 1.7 : .9); }
/** A cada toque: se a música ainda não chegou, tenta de novo; de graça quando está tudo certo. */
export const nudge = () => void load();
export const mute = (silent: boolean) => { audible = !silent; level(); };
export const away = (hidden: boolean) => { here = !hidden; level(); };
export const playing = () => wanted;
export const toggle = () => { wanted = !wanted; try { localStorage.setItem(KEY, wanted ? '1' : '0'); } catch { /* sem armazenamento */ } level(); return wanted; };
export const state = () => ({ wanted, audible, here, level: ac ? out.gain.value : 0, song, loop: [FROM, LOOP] as const, dip: ac ? dip.gain.value : 1, context: ac?.state });
