import type { Parcel } from './hand.ts';

/**
 * Mão esculpida no build (vite.config.ts) e guardada em arquivo: o celular só baixa e abre, em vez de esculpir.
 * Cada número vira inteiro numa grade fina (posição a dois centésimos de milímetro), guardado como diferença para o vizinho e com os
 * bytes altos separados dos baixos, que é o que o gzip aperta bem. Depois do cabeçalho em JSON vêm só esses bytes.
 */
export type Hands = Pick<Parcel, 'grip' | 'parts'>;
type Entry = { of: 'index' | 'attribute' | 'morph'; name: string; size: number; count: number; whole: boolean; step: number; base: number; wide: boolean };
const GRID: Record<string, number> = { position: 16000, normal: 1023, skinWeight: 2047, flex: 1023, nailUV: 1023 };

export function pack({ grip, parts }: Hands): Uint8Array<ArrayBuffer> {
  const planes: Uint8Array[] = [];
  const write = (of: Entry['of'], name: string, a: ArrayLike<number>, size: number): Entry => {
    const whole = a instanceof Uint16Array; let lo = Infinity, hi = -Infinity; for (let i = 0; i < a.length; i++) { lo = Math.min(lo, a[i]); hi = Math.max(hi, a[i]); }
    // O zero cai sempre num ponto da grade: o que não se mexe continua sem se mexer
    const step = whole ? 1 : (hi - lo) / (GRID[name] ?? 254) || 1, base = Math.round(lo / step), wide = Math.round(hi / step) - base > 255, M = wide ? 65536 : 256, count = a.length / size;
    if (whole && !['index', 'skinIndex'].includes(name) || Math.round(hi / step) - base >= M) throw new Error(`Mão: ${name} não cabe no formato.`);
    for (let c = 0; c < size; c++) { const low = new Uint8Array(count), high = new Uint8Array(wide ? count : 0); let last = 0; for (let i = 0; i < count; i++) { const u = Math.round(a[i * size + c] / step) - base, d = u - last & M - 1, z = d < M / 2 ? d * 2 : (M - d) * 2 - 1; last = u; low[i] = z; if (wide) high[i] = z >> 8; } planes.push(low, high); }
    return { of, name, size, count, whole, step, base, wide };
  };
  const list = parts.map(p => [write('index', 'index', p.index, 1), ...p.attributes.map(([name, a, size]) => write('attribute', name, a, size)), ...p.morphs.flatMap(([name, all]) => all.map(a => write('morph', name, a, 3)))]);
  const head = new TextEncoder().encode(JSON.stringify({ grip, list })), out = new Uint8Array(4 + head.length + planes.reduce((s, p) => s + p.length, 0)); new DataView(out.buffer).setUint32(0, head.length); out.set(head, 4);
  let at = 4 + head.length; for (const p of planes) { out.set(p, at); at += p.length; } return out;
}
/** O que transferir entre a oficina e a página, sem copiar. */
export const loads = ({ parts }: Pick<Hands, 'parts'>) => [...new Set(parts.flatMap(p => [p.index, ...p.attributes.map(a => a[1]), ...p.morphs.flatMap(m => m[1])].map(a => a.buffer as ArrayBuffer)))];
export function unpack(bytes: Uint8Array): Hands {
  const length = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0), { grip, list } = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + length))) as { grip: Hands['grip']; list: Entry[][] }; let at = 4 + length;
  if (bytes.length !== at + list.flat().reduce((s, e) => s + e.count * e.size * (e.wide ? 2 : 1), 0)) throw new Error('Mão incompleta.');
  const read = ({ name, size, count, whole, step, base, wide }: Entry) => {
    const a = whole ? new Uint16Array(count * size) : new Float32Array(count * size), mask = wide ? 65535 : 255;
    for (let c = 0; c < size; c++) { let u = 0; for (let i = 0; i < count; i++) { const z = bytes[at + i] | (wide ? bytes[at + count + i] << 8 : 0); u = u + (z & 1 ? -(z + 1 >> 1) : z >> 1) & mask; a[i * size + c] = (u + base) * step; } at += count * (wide ? 2 : 1); }
    // Os pesos dos ossos têm de somar 1, ou o arredondamento puxaria a pele do lugar
    if (name === 'skinWeight') for (let i = 0; i < a.length; i += size) { let sum = 0; for (let c = 0; c < size; c++) sum += a[i + c]; for (let c = 0; c < size; c++) a[i + c] /= sum || 1; }
    return a;
  };
  return { grip, parts: list.map(entries => {
    const part: Hands['parts'][number] = { index: new Uint16Array(), attributes: [], morphs: [] };
    for (const e of entries) { const a = read(e); if (e.of === 'index') part.index = a; else if (e.of === 'attribute') part.attributes.push([e.name, a, e.size]); else { const m = part.morphs.find(m => m[0] === e.name); if (m) m[1].push(a); else part.morphs.push([e.name, [a]]); } } return part;
  }) };
}
