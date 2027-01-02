/**
 * Prepara a música do jogo: pega a batida que Vinicius mandou, leva para longe na rua (`rua.ts`), põe o murmúrio de gente por cima e
 * grava uma volta sem emenda. Roda à mão, só quando a música ou o volume mudar; precisa do ffmpeg. O áudio original não fica no repositório.
 *   node --experimental-strip-types reference/trilha/prepara.ts batida.mp3
 */
import { execFileSync } from 'node:child_process';
import { Gente, Rua, sorteio } from './rua.ts';
const SR = 24000, [, , entrada, saida = 'src/street/musica.mp3'] = process.argv;
/** Volta: sete giros da batida. Dura um número inteiro de amostras em 44,1 e em 48 kHz, para o navegador repetir sem degrau. */
const VOLTA = 11151 / 300 * SR, COMECO = 3.0, FOLGA = .15, SOBRA = .3;
const BATIDA = Number(process.env.BATIDA ?? .9), MURMURIO = Number(process.env.MURMURIO ?? .056);
const pcm = execFileSync('ffmpeg', ['-v', 'error', '-i', entrada, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 2 ** 28 }), x = new Float32Array(pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.length));
// a emenda fica no instante mais quieto perto do começo escolhido
const curta = Math.round(.03 * SR); let inicio = 0, quieto = Infinity; for (let i = Math.round(COMECO * SR); i < (COMECO + 1.3) * SR; i += 60) { let e = 0; for (let j = 0; j < curta; j++) e += x[i + j] ** 2 + x[i + j + VOLTA] ** 2; if (e < quieto) { quieto = e; inicio = i; } }
const volta = new Float32Array(VOLTA); for (let i = 0; i < VOLTA; i++) volta[i] = x[inicio + i]; for (let i = 0; i < curta; i++) { const w = i / curta; volta[i] = x[inicio + i] * w + x[inicio + VOLTA + i] * (1 - w); }
// duas voltas pela rua: a segunda já traz o eco da primeira; no fim ela se dissolve no que vinha antes do começo
const BLOCO = 60000, n = Math.ceil(2 * VOLTA / BLOCO), L = new Float32Array(n * BLOCO), R = new Float32Array(n * BLOCO), rua = new Rua(SR, BLOCO, sorteio(21)), gente = new Gente(SR, sorteio(1753));
for (let b = 0; b < n; b++) { const fala = gente.bloco(BLOCO), s = fala.map((v, i) => v * MURMURIO + volta[(b * BLOCO + i) % VOLTA] * BATIDA), [l, r] = rua.passa(s); L.set(l, b * BLOCO); R.set(r, b * BLOCO); }
const MISTURA = 1.5 * SR, lado = (y: Float32Array, i: number) => { const w = Math.max(0, (i - VOLTA + MISTURA) / MISTURA); return y[VOLTA + i] * (1 - w) + y[i] * w; };
const total = Math.round((FOLGA + SOBRA) * SR) + VOLTA, out = new Float32Array(total * 2); for (let i = 0; i < total; i++) { const k = (i - Math.round(FOLGA * SR) + VOLTA) % VOLTA; out[i * 2] = lado(L, k); out[i * 2 + 1] = lado(R, k); }
let pico = 0; for (const v of out) pico = Math.max(pico, Math.abs(v)); console.log('começo', (inicio / SR).toFixed(3), 's; volta', VOLTA / SR, 's; pico', pico.toFixed(3));
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(SR), '-ac', '2', '-i', '-', ...(saida.endsWith('.mp3') ? ['-c:a', 'libmp3lame', '-b:a', '64k', '-map_metadata', '-1'] : []), saida], { input: Buffer.from(out.buffer) });
