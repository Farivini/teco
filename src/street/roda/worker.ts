/** Toca a roda fora da linha principal: cada pedido devolve um bloco de 2,5 s. */
import { Banda } from './banda.ts';
let banda: Banda | undefined;
onmessage = (e: MessageEvent<{ semente: number }>) => { banda ??= new Banda(e.data.semente); const [l, r] = banda.bloco(); (postMessage as (m: unknown, t: Transferable[]) => void)({ l, r }, [l.buffer, r.buffer]); };
