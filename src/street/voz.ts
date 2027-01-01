/** Voz da sala. O microfone entra desligado, e qualquer falha daqui termina num recado: a partida não espera por ela. */
import * as sound from './sound.ts';
import type { Meeting, Peer } from './voz-sdk.ts';
export type VoiceMessage = { type: 'voice'; ok?: boolean; token?: string; dura?: number; motivo?: string };
type Room = { players: { id: string; nick: string }[]; voice?: { id: string; lugar: number }[] };
type Heard = { el: HTMLAudioElement; track: MediaStreamTrack; blocked: boolean };
type Ear = { track: MediaStreamTrack; level: () => number; close: () => void };
const WAITS = [3, 6, 12, 20], ANSWER = 40000, JOIN = 25000, EARLY = 4 * 60000, LOUD = .012;
const make = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
const press = (text: string, fn: () => void, cls = '') => { const b = make('button', cls, text); b.type = 'button'; b.onclick = fn; return b; };
const late = <T>(work: Promise<T>, ms: number) => { let t = 0; return Promise.race([work, new Promise<never>((_, no) => { t = window.setTimeout(() => no(Error('demorou')), ms); })]).finally(() => clearTimeout(t)); };

export function createVoice(send: (message: object) => boolean) {
  const $ = (id: string) => document.getElementById(id) as HTMLButtonElement, mic = $('voice'), people = $('voices');
  const view = make('section', 'online-voice'), status = make('p', 'online-note'), list = make('ul', 'voice-people'), controls = make('div', 'online-controls'), note = make('p', 'voice-note');
  const main = press('', () => void tap(), 'main'), quit = press('Sair da voz', () => { stop(); say('Você saiu da voz.'); }), unlock = press('Liberar o som', () => { sound.wake(); replay(); });
  const sheet = make('section', 'online-layer'), panel = make('div', 'online-panel'), shut = press('Fechar', () => { sheet.hidden = true; });
  controls.append(main, quit, unlock); view.append(make('h2', '', 'Voz'), status, controls, list); status.setAttribute('role', 'status'); note.setAttribute('role', 'status');
  sheet.hidden = note.hidden = true; sheet.setAttribute('aria-label', 'Voz da sala'); sheet.append(panel); document.body.append(sheet, note); sheet.onclick = e => { if (e.target === sheet) sheet.hidden = true; };
  mic.onclick = () => void tap(); people.onclick = () => { panel.replaceChildren(view, shut); sheet.hidden = false; note.hidden = true; render(); };

  let room: Room | undefined, me = '', phase: 'off' | 'entering' | 'in' = 'off', meeting: Meeting | undefined, run = 0, tries = 0, since = 0;
  let timer = 0, renewal = 0, meter = 0, noteTimer = 0, waiting = false, renewing = false, keepMic = false, busy = false, exits = 0, sdk: Promise<typeof import('./voz-sdk.ts')> | undefined;
  const muted = new Set<string>(), heard = new Map<string, Heard>(), ears = new Map<string, Ear>(), spoke = new Map<string, number>();
  const available = () => !!room?.voice && room.players.some(p => p.id === me), seated = () => !!room?.voice?.some(v => v.id === me);
  /** Para a Cloudflare a pessoa é só "Jogador 3"; quem sabe o nick é a sala. */
  const who = (peer: Peer) => { const seat = /^Jogador ([1-5])$/.exec(peer.name)?.[1]; return room?.voice?.find(v => v.lugar === Number(seat))?.id ?? peer.id; };
  const nick = (id: string) => room?.players.find(p => p.id === id)?.nick ?? 'Alguém';
  const load = () => sdk ??= import('./voz-sdk.ts').catch(e => { sdk = undefined; throw e; });
  function say(text: string) { status.textContent = text; note.textContent = text; note.hidden = !text || view.isConnected && !view.closest('[hidden]'); clearTimeout(noteTimer); noteTimer = window.setTimeout(() => { note.hidden = true; }, 4500); render(); }

  async function tap() {
    sound.wake(); if (phase === 'off') { enter(); return; }
    if (phase !== 'in' || !meeting || busy) return; const m = meeting, on = m.self.audioEnabled, left = exits; busy = true; render();
    const opened = on ? undefined : openMic(m);
    try { if (on) await m.self.disableAudio(); else await late(opened!, 60000); if (meeting === m) { if (m.self.audioEnabled) say('Microfone ligado. Todos na voz ouvem você.'); else if (on) say('Microfone desligado.'); else if (left === exits) say(refused); } }
    catch { if (meeting === m) say(refused); }
    busy = false; keepMic = renewing && m.self.audioEnabled; if (document.hidden) hush(); render();
  }
  /** O celular pode levar um tempo para abrir o microfone. Se nesse meio a chamada acabou, ou a pessoa saiu da tela, ele não fica aberto. */
  async function openMic(m: Meeting) { const left = exits; await m.self.enableAudio(); if (meeting !== m) hang(m); else if (left !== exits || document.hidden) await shutMic(m); }
  const refused = 'O celular não liberou o microfone. Libere nas permissões do site e toque de novo.';
  function enter() {
    if (!available()) return;
    if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) { say('Este navegador não tem voz. Abra o jogo no Safari ou no Chrome.'); return; }
    phase = 'entering'; tries = 0; load().catch(() => {}); say('Entrando na voz…'); ask();
  }
  /** Pede o passe à sala. Sem conexão com ela, espera a próxima notícia. */
  function ask() { clearTimeout(timer); waiting = !send({ type: 'voice', on: true }); if (!waiting) timer = window.setTimeout(retry, ANSWER); }
  function retry() {
    clearTimeout(timer); const wait = WAITS[tries++]; if (wait === undefined) { stop(); say('A voz está fora do ar. A partida continua normal.'); return; }
    if (!renewing) phase = 'entering'; timer = window.setTimeout(ask, wait * (800 + Math.random() * 400)); render();
  }
  /** Caiu, ou o servidor tirou: volta sozinha, mas sempre com o microfone desligado. */
  function fell() { drop(); renewing = keepMic = false; if (performance.now() - since > 60000) tries = 0; say('A voz caiu. Voltando…'); retry(); }
  function answer(m: VoiceMessage) {
    if (phase === 'off') { if (m.ok) send({ type: 'voice', on: false }); return; } clearTimeout(timer);
    if (m.ok && m.token) void join(m.token, Number(m.dura) || 0);
    else if (m.motivo === 'teto') { stop(); say('A voz já usou a cota grátis deste mês. A partida continua normal.'); } else retry();
  }
  async function join(token: string, dura: number) {
    const again = renewing, open = keepMic, left = exits; drop(); renewing = keepMic = false; const own = ++run; let next: Meeting | undefined;
    const opening = (async () => (await load()).open(token, tries % 2 === 0))();
    try {
      next = await late(opening, JOIN); if (own !== run) { hang(next); return; }
      const m = meeting = next; m.self.on('roomLeft', () => { if (meeting !== m) return; if (renewing) drop(); else if (phase === 'in') fell(); });
      m.self.on('audioUpdate', render); for (const e of ['participantJoined', 'participantLeft', 'audioUpdate']) m.participants.joined.on(e, render);
      await late(m.join(), JOIN); if (own !== run) { hang(m); return; }
      if (m.self.audioEnabled) await m.self.disableAudio();
      if (open && left === exits && !document.hidden) await openMic(m).catch(() => {}); if (own !== run) { hang(m); return; }
      phase = 'in'; since = performance.now(); renewal = window.setTimeout(renew, Math.max(60000, dura - EARLY)); meter = window.setInterval(listen, 150);
      if (again) render(); else say('Você está ouvindo. Toque no microfone para falar.');
    } catch { if (own === run) { if (meeting) drop(); else if (next) hang(next); else opening.then(hang, () => {}); retry(); } }
  }
  /** O passe dura uma hora: pede outro antes, e quem estava falando continua falando. */
  function renew() { if (phase !== 'in' || !meeting) return; renewing = true; keepMic = meeting.self.audioEnabled; tries = 0; ask(); }
  function hang(m: Meeting) { void (async () => { try { if (m.self.audioEnabled) await late(m.self.disableAudio(), 2000); } catch { /* já fechou */ } try { await late(m.leave(), 3000); } catch { /* já saiu */ } })(); }
  function drop() {
    run++; clearTimeout(renewal); clearInterval(meter); const m = meeting; meeting = undefined; if (m) hang(m);
    heard.forEach(silence); heard.clear(); ears.forEach(e => e.close()); ears.clear(); spoke.clear(); shine();
  }
  function stop() { const was = phase !== 'off'; phase = 'off'; clearTimeout(timer); waiting = renewing = keepMic = false; drop(); if (was) send({ type: 'voice', on: false }); render(); }
  /** Saiu da tela com o microfone aberto: desliga, para ninguém ser ouvido sem saber. */
  function hush() { exits++; keepMic = false; if (meeting?.self.audioEnabled) void shutMic(meeting); }
  async function shutMic(m: Meeting) {
    try { await m.self.disableAudio(); } catch { if (meeting === m && m.self.audioEnabled) fell(); return; } // não desligou: sai da chamada e volta sem microfone
    if (meeting === m) say('O microfone desligou quando você saiu do jogo. Toque nele para voltar a falar.');
  }

  function play(h: Heard) { if (h.el.muted || !h.el.paused) return; h.el.play().then(() => { h.blocked = false; }, () => { h.blocked = true; }).then(() => { unlock.hidden = ![...heard.values()].some(x => x.blocked && !x.el.muted); }); }
  const replay = () => heard.forEach(play), silence = (h: Heard) => { h.el.pause(); h.el.srcObject = null; h.el.remove(); };
  /** Quem está falando, medido pelo volume: o aviso do SDK só chega quando a pessoa muda. */
  function listen() {
    const now = performance.now(), live = new Map<string, MediaStreamTrack>(); if (!meeting) return;
    for (const p of [meeting.self as Peer, ...meeting.participants.joined.values()]) if (p.audioEnabled && p.audioTrack?.readyState === 'live') live.set(p === meeting.self ? me : who(p), p.audioTrack);
    for (const [id, e] of ears) if (live.get(id) !== e.track) { e.close(); ears.delete(id); }
    for (const [id, track] of live) { let e = ears.get(id); if (!e) { const ear = sound.ear(track); if (!ear) continue; e = { track, ...ear }; ears.set(id, e); } if (e.level() > LOUD) spoke.set(id, now); }
    shine();
  }
  function shine() {
    const now = performance.now(), loud = (id: string) => now - (spoke.get(id) ?? -1e9) < 450 && !muted.has(id);
    document.querySelectorAll<HTMLElement>('#points .side').forEach((e, i) => e.classList.toggle('talking', !!room?.players[i] && loud(room.players[i].id)));
    for (const row of list.children as Iterable<HTMLElement>) row.classList.toggle('talking', loud(row.dataset.id!));
  }
  function render() {
    const here = available(), on = !!meeting?.self.audioEnabled, inside = phase === 'in';
    view.hidden = mic.hidden = !here; people.hidden = !here || !inside; if (!here) sheet.hidden = true;
    const text = inside ? on ? 'Desligar microfone' : 'Ligar microfone' : phase === 'off' ? 'Entrar na voz' : 'Entrando na voz…';
    mic.setAttribute('aria-label', text); mic.setAttribute('aria-pressed', String(on)); mic.dataset.voice = phase; main.textContent = text; main.disabled = mic.disabled = phase === 'entering' || busy; quit.hidden = phase === 'off';
    if (phase === 'off' && !status.textContent) status.textContent = 'Você entra só ouvindo, com o microfone desligado. Nada é gravado.';
    const peers = inside && meeting ? [...meeting.participants.joined.values()] : [], rows = new Map(peers.map(p => [who(p), p])); if (inside && meeting) rows.set(me, meeting.self);
    for (const row of [...list.children] as HTMLElement[]) if (!rows.has(row.dataset.id!)) row.remove();
    for (const [id, p] of rows) {
      let row = [...list.children as Iterable<HTMLElement>].find(r => r.dataset.id === id);
      if (!row) { row = make('li'); row.dataset.id = id; row.append(make('b'), make('span')); if (id !== me) row.append(press('', () => { if (!muted.delete(id)) muted.add(id); render(); })); list.append(row); }
      const [name, state, hush] = row.children as unknown as HTMLElement[], off = muted.has(id); name.textContent = id === me ? 'Você' : nick(id); state.textContent = off ? 'silenciado por você' : p.audioEnabled ? 'microfone ligado' : 'só ouvindo';
      if (hush) { hush.textContent = off ? 'Ouvir' : 'Silenciar'; hush.setAttribute('aria-label', hush.textContent + ' ' + name.textContent); }
    }
    for (const [id, p] of rows) {
      if (id === me) continue; const track = p.audioTrack; let h = heard.get(id); if (!p.audioEnabled || !track || track.readyState !== 'live') { if (h) { silence(h); heard.delete(id); } continue; }
      if (h?.track !== track) { if (h) silence(h); const el = make('audio'); el.autoplay = true; el.setAttribute('playsinline', ''); el.hidden = true; el.srcObject = new MediaStream([track]); document.body.append(el); h = { el, track, blocked: false }; heard.set(id, h); }
      h.el.muted = muted.has(id); play(h);
    }
    for (const [id, h] of heard) if (!rows.has(id)) { silence(h); heard.delete(id); }
    unlock.hidden = ![...heard.values()].some(h => h.blocked && !h.el.muted); shine();
  }
  addEventListener('visibilitychange', () => { if (document.hidden) hush(); else { replay(); render(); } });
  addEventListener('pointerup', replay, { capture: true, passive: true });
  render();
  return {
    view, answer,
    /** Notícia da sala; sem sala, desliga tudo. */
    update(next?: Room, id = '') {
      if (id !== me) { ears.forEach(e => e.close()); ears.clear(); } room = next; me = id;
      if (!available()) { if (phase !== 'off') stop(); status.textContent = ''; if (!next) muted.clear(); } else if (waiting) ask(); else if (phase === 'in' && !renewing && !seated()) fell();
      render();
    },
  };
}
