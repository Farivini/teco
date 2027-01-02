/** Sons sintetizados em WebAudio, portados do protótipo V1. */
import * as music from './music.ts';
let ac: AudioContext | undefined, master: GainNode, noise: AudioBuffer, roll: GainNode, tone: BiquadFilterNode, enabled = true;
export function wake() {
  try {
    if (!ac) {
      ac = new AudioContext(); master = ac.createGain(); master.gain.value = enabled ? .6 : 0; master.connect(ac.destination);
      noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); let s = 924; for (let i = 0; i < d.length; i++) { s = (s * 16807) % 2147483647; d[i] = s / 1073741823 - 1; }
      const src = ac.createBufferSource(); src.buffer = noise; src.loop = true; roll = ac.createGain(); roll.gain.value = 0; tone = ac.createBiquadFilter(); tone.type = 'bandpass'; tone.Q.value = .8; src.connect(tone).connect(roll).connect(master); src.start(); music.start(ac, master);
    }
    if (ac.state !== 'running') void ac.resume().then(music.nudge, () => {}); else { music.nudge(); alive(); }
  } catch { /* sem áudio */ }
}
let looking = false;
/** Depois de travar a tela, o iPhone às vezes diz que o som está ligado com o relógio dele parado. Se não andou em meio segundo, desliga e liga. */
function alive() {
  if (looking || !ac) return; looking = true; const c = ac, t = c.currentTime;
  setTimeout(() => { looking = false; if (document.hidden || c.state !== 'running' || c.currentTime !== t) return; void c.suspend().then(() => c.resume()).then(music.nudge, () => {}); }, 500);
}
function play(f: number, d: number, g: number, grain = false, end = f) {
  if (!ac || !enabled) return;
  const t = ac.currentTime, gain = ac.createGain(); let src: AudioBufferSourceNode | OscillatorNode;
  if (grain) { src = ac.createBufferSource(); src.buffer = noise; const k = ac.createBiquadFilter(); k.frequency.value = f; src.connect(k).connect(gain); }
  else { src = ac.createOscillator(); src.frequency.value = f; src.frequency.exponentialRampToValueAtTime(end, t + d); src.connect(gain); }
  gain.gain.setValueAtTime(1e-5, t); gain.gain.linearRampToValueAtTime(g, t + .002); gain.gain.exponentialRampToValueAtTime(1e-5, t + d); gain.connect(master); src.start(t); src.stop(t + d + .01);
}
const buzz = (n: number) => { try { navigator.vibrate?.(n); } catch { /* indisponível */ } };
export const flick = (p: number) => { music.duck(true); play(2900, .064, .6, true); play(430, .08, .4, false, 88); play(1300, .043, .15); buzz(10 + 13 * p); };
/** Dedão armando: um clique por degrau. */
export const cock = (k: number) => { music.duck(false); play(900 + 700 * k, .022, .05 + .07 * k); play(2600, .014, .12, true); buzz(6); };
/** Cada batida sai num tom um pouco diferente; a forte ganha corpo embaixo e um fio de vidro que fica. */
export const glass = (speed: number) => {
  const k = Math.max(.14, Math.min(1, speed / 2)), v = .96 + Math.random() * .08, hard = Math.max(0, Math.min(1, (speed - 1) / 2.5));
  play(2330 * v, .157, .3 * k); play(3830 * v, .1, .2 * k); play(6210 * v, .05, .12 * k); play(4100, .021, .45 * k, true);
  if (hard) { play(760 * v, .07, .34 * hard, false, 240); play(1500, .03, .3 * hard, true); play(5170 * v, .34, .05 * hard); } if (speed > .4) buzz(9 + 13 * hard);
};
/** Batida seca do vidro no concreto ou numa pedra. */
export const stone = (speed: number) => { const k = Math.max(.12, Math.min(1, speed / 3)); play(1500, .05, .5 * k, true); play(310, .07, .34 * k, false, 150); play(3300, .035, .12 * k); if (speed > .8) buzz(12); };
/** Queda na terra batida. */
export const dirt = (speed: number) => { const k = Math.max(.15, Math.min(1, speed / 6)); play(240, .09, .7 * k, true); play(120, .1, .3 * k, false, 60); };
/** Mede o volume de uma voz sem tocá-la: serve só para acender o nome de quem fala. */
export function ear(track: MediaStreamTrack) {
  if (!ac) return; try {
    const src = ac.createMediaStreamSource(new MediaStream([track])), meter = ac.createAnalyser(), wave = new Float32Array(meter.fftSize = 512); src.connect(meter);
    return { level: () => { meter.getFloatTimeDomainData(wave); let sum = 0; for (const v of wave) sum += v * v; return Math.sqrt(sum / wave.length); }, close: () => src.disconnect() };
  } catch { return; }
}
export const goal = (combo: number) => play(1050 + combo * 175, .24, .13);
export const rolling = (speed: number) => { if (!ac || !roll) return; tone.frequency.value = 150 + speed * 160; roll.gain.setTargetAtTime(Math.min(.14, speed * .06), ac.currentTime, .03); };
export const toggle = () => { enabled = !enabled; wake(); if (ac) master.gain.value = enabled ? .6 : 0; music.mute(!enabled); return enabled; };
/** Em segundo plano a música para; o aviso de "Sua vez!" continua. */
export const rest = (hidden: boolean) => { if (!ac) return; if (hidden) rolling(0); else wake(); music.away(hidden); };
