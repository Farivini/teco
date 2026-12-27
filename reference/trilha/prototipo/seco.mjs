import { toca, sequencia, SR } from './render.mjs'; import { writeFileSync } from 'fs';
const [ev] = sequencia(7, 600), [l] = toca(ev, 600, { perto: true, ganho: .5 }); writeFileSync('../medidas/seco7.f32', Buffer.from(l.buffer)); console.log(l.length / SR, 's');
