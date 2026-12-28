/** Fica num arquivo à parte: são uns 160 KB que só baixam quando alguém toca no microfone. */
import RealtimeKit from '@cloudflare/realtimekit';
export type Peer = { id: string; name: string; audioEnabled: boolean; audioTrack?: MediaStreamTrack };
type On = (event: string, fn: (data?: { state?: string; kind?: string }) => void) => unknown;
/** Só o pedaço do SDK que o jogo usa. */
export type Meeting = {
  self: Peer & { enableAudio(): Promise<void>; disableAudio(): Promise<void>; on: On };
  participants: { joined: { values(): Iterable<Peer>; on: On } };
  join(): Promise<void>; leave(): Promise<void>;
};
/** Só áudio, microfone desligado e sem mandar registro de uso. `relay`: o caminho que passou no teste dos dois celulares. */
export const open = async (token: string, relay: boolean) => await RealtimeKit.init({ authToken: token, defaults: { audio: false, video: false }, modules: { tracing: false }, overrides: { forceRelay: relay } }) as unknown as Meeting;
