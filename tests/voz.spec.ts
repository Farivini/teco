import { test, expect, type Page, type WebSocketRoute } from '@playwright/test';
// Sala e Cloudflare de mentira: aqui se confere o que a pessoa vê e toca. A corrente de verdade entre os servidores está em server/test/voz.test.ts.
const ME = '00000000-0000-4000-8000-00000000000a', ANA = '00000000-0000-4000-8000-00000000000b', BETO = '00000000-0000-4000-8000-00000000000c';
const SDK = `
const tone=()=>{const c=window.tomAc??=new AudioContext(),o=c.createOscillator(),d=c.createMediaStreamDestination();o.connect(d);o.start();void c.resume();return d.stream.getAudioTracks()[0];};
const bus=()=>{const l={};return{on:(e,f)=>{(l[e]??=[]).push(f);},emit:(e,d)=>(l[e]??[]).forEach(f=>f(d))};};
const v=window.voz={opens:[],left:0,peers:new Map()};
export async function open(token,relay){
  v.opens.push({token,relay});if(v.fail)throw Error('sem voz');const s=bus(),j=bus();
  const self={id:'eu',name:'Jogador 1',audioEnabled:false,on:s.on,async enableAudio(){if(v.deny)throw Error('negado');if(v.hold)await new Promise(r=>{v.release=r;});self.audioTrack=tone();self.audioEnabled=true;s.emit('audioUpdate');},async disableAudio(){self.audioTrack?.stop();self.audioEnabled=false;s.emit('audioUpdate');}};
  v.self=self;v.kick=()=>s.emit('roomLeft',{state:'kicked'});v.join=(name)=>{const p={id:'p'+name,name,audioEnabled:true,audioTrack:tone()};v.peers.set(p.id,p);j.emit('participantJoined',p);};
  return{self,participants:{joined:{values:()=>v.peers.values(),on:j.on}},async join(){},async leave(){v.left++;}};
}`;
type Fake = { opens: { token: string; relay: boolean }[]; left: number; self: { audioEnabled: boolean }; kick(): void; join(name: string): void; fail?: boolean; deny?: boolean; hold?: boolean; release?: () => void };
const fake = <T,>(page: Page, fn: (v: Fake) => T) => page.evaluate(`(${fn})(window.voz)`) as Promise<T>;

async function room(page: Page, options: { voice?: boolean } = {}) {
  let ws!: WebSocketRoute, version = '', phase = 'lobby', downloads = 0, hellos = 0; const asked: boolean[] = [], person = (id: string, nick: string) => ({ id, nick, shooter: 'tradicional', bag: 5, wins: 0, ready: false, connected: true });
  const seats = [{ id: ANA, lugar: 3 }, { id: BETO, lugar: 2 }];
  const send = () => ws.send(JSON.stringify({ type: 'state', me: ME, state: { code: 'ABCDEFGH', version, phase, owner: ME, players: [person(ME, 'Eu'), person(ANA, 'Ana'), person(BETO, 'Beto')], spectators: [], stake: 1, chat: [], friendly: false, serverNow: Date.now(), ...(options.voice === false ? {} : { voice: seats }), ...(phase === 'play' ? { matchId: 'm', seed: 5, seq: 0, turn: 0, deadline: Date.now() + 60000 } : {}) } }));
  const seat = (on: boolean) => { const i = seats.findIndex(s => s.id === ME); if (i >= 0) seats.splice(i, 1); if (on) seats.push({ id: ME, lugar: 1 }); send(); };
  const say = (m: object) => ws.send(JSON.stringify({ type: 'voice', ...m })); let reply: () => void = () => { seat(true); say({ ok: true, token: 'passe-' + asked.length, dura: 3_600_000 }); };
  await page.route('**/assets/voz-sdk-*.js', r => { downloads++; return r.fulfill({ contentType: 'text/javascript', body: SDK }); });
  await page.route('https://teco-sala.viniciusfarineli.workers.dev/**', r => r.fulfill({ json: { ok: true, code: 'ABCDEFGH', profile: { nick: 'Eu', marbles: 5, wins: 0 } } }));
  await page.routeWebSocket(/\/room\//, route => { ws = route; route.onMessage(raw => { if (raw === 'ping') { route.send('pong'); return; } const m = JSON.parse(String(raw)); if (m.type === 'hello') { hellos++; send(); } if (m.type === 'voice') { asked.push(m.on); if (m.on) reply(); else seat(false); } }); });
  await page.goto('/rua.html'); await expect(page.locator('#loading')).toHaveAttribute('data-result', 'ok', { timeout: 60_000 }); version = (await page.locator('#loading').getAttribute('data-version'))!;
  await page.locator('#create-room').tap(); await page.getByRole('textbox', { name: 'Nick', exact: true }).fill('Eu'); await page.getByRole('button', { name: 'Continuar', exact: true }).tap(); await expect(page.locator('#picker')).toBeVisible({ timeout: 45_000 }); await page.locator('#picker .main').tap();
  await expect(page.locator('.online-players li')).toHaveCount(3, { timeout: 20_000 });
  return { asked, downloads: () => downloads, hellos: () => hellos, cut: (reason: string) => ws.close({ code: 1000, reason }), say, seat, send, play: () => { phase = 'play'; send(); }, on: (fn: () => void) => { reply = fn; } };
}

for (const viewport of [{ width: 393, height: 852 }, { width: 852, height: 393 }]) test(`voz: entra ouvindo, fala, silencia uma pessoa e sai, em ${viewport.width}x${viewport.height}`, async ({ browser }) => {
  test.setTimeout(180_000); const page = await browser.newPage({ viewport, hasTouch: true, isMobile: true }), errors: string[] = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const r = await room(page), box = page.locator('.online-voice'); expect(r.downloads(), 'nada de voz é baixado antes do toque').toBe(0); await expect(box.locator('li')).toHaveCount(0); await expect(box).toContainText('microfone desligado');
  await box.getByRole('button', { name: 'Entrar na voz' }).tap(); await expect(box.getByRole('button', { name: 'Ligar microfone' })).toBeVisible(); expect(r.asked).toEqual([true]); expect(await fake(page, v => v.self.audioEnabled)).toBe(false); expect(await fake(page, v => v.opens)).toEqual([{ token: 'passe-1', relay: true }]);
  await fake(page, v => { v.join('Jogador 3'); v.join('Jogador 2'); }); await expect(box.locator('li b')).toHaveText(['Você', 'Ana', 'Beto']);
  for (const b of await box.getByRole('button').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44); await page.screenshot({ path: test.info().outputPath('sala.png') });
  // Quem reconecta aparece dois instantes em dobro: continua uma linha e um som só.
  await fake(page, v => { v.join('Jogador 2'); }); await expect(box.locator('li')).toHaveCount(3); expect(await page.locator('audio').count()).toBe(2);
  r.play(); await expect(page.locator('#loading')).toHaveAttribute('data-phase', /aim|watch/, { timeout: 60_000 });
  // No jogo: o nome de quem fala acende, os botões cabem na tela e não cobrem nada tocável.
  const side = (i: number) => page.locator('#points .side').nth(i); await expect(side(1)).toHaveClass(/talking/); await expect(side(2)).toHaveClass(/talking/); await expect(side(0)).not.toHaveClass(/talking/);
  const mic = page.locator('#voice'); await expect(mic).toHaveAttribute('aria-label', 'Ligar microfone'); const tools = await Promise.all(['#voice', '#voices', '#music', '#sound', '#reset', '#force', '#grip', '#turn', '#points', '#stance', '#hold', '#hint'].map(async id => ({ id, b: await page.locator(id).boundingBox() })));
  for (const { id, b } of tools.slice(0, 5)) { expect(b, id).toBeTruthy(); expect(Math.min(b!.width, b!.height), id).toBeGreaterThanOrEqual(44); expect(b!.x + b!.width).toBeLessThanOrEqual(viewport.width); for (const o of tools) if (o.id !== id && o.b) expect(b!.x + b!.width <= o.b.x + 1 || o.b.x + o.b.width <= b!.x + 1 || b!.y + b!.height <= o.b.y + 1 || o.b.y + o.b.height <= b!.y + 1, `${id} em cima de ${o.id}`).toBe(true); }
  await page.waitForTimeout(400); await page.screenshot({ path: test.info().outputPath('jogo.png') });
  await mic.tap(); await expect(mic).toHaveAttribute('aria-pressed', 'true'); await expect(side(0)).toHaveClass(/talking/); await expect(page.locator('.voice-note')).toContainText('Todos na voz ouvem você');
  await page.locator('#voices').tap(); const sheet = page.getByLabel('Voz da sala'); await expect(await page.locator('.voice-note').isVisible()).toBe(false); await sheet.getByRole('button', { name: 'Silenciar Ana' }).tap(); await expect(sheet.locator('li').nth(1)).toContainText('silenciado por você'); await expect(side(1)).not.toHaveClass(/talking/); await expect(side(2)).toHaveClass(/talking/);
  expect(await page.evaluate(() => [...document.querySelectorAll('audio')].map(a => a.muted))).toEqual([true, false]); await page.screenshot({ path: test.info().outputPath('lista.png') });
  // Sair da tela com o microfone aberto desliga o microfone, e só ele.
  await sheet.getByRole('button', { name: 'Fechar' }).tap(); await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange', { bubbles: true })); }); await expect(mic).toHaveAttribute('aria-pressed', 'false'); await expect(side(2)).toHaveClass(/talking/);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: false }); document.dispatchEvent(new Event('visibilitychange', { bubbles: true })); });
  await fake(page, v => { v.deny = true; }); await mic.tap(); await expect(page.locator('.voice-note')).toContainText('não liberou o microfone'); await expect(mic).toHaveAttribute('aria-pressed', 'false');
  await page.locator('#voices').tap(); await sheet.getByRole('button', { name: 'Sair da voz' }).tap(); await expect(mic).toHaveAttribute('aria-label', 'Entrar na voz'); expect(r.asked).toEqual([true, false]); await expect.poll(() => fake(page, v => v.left)).toBe(1); expect(await page.locator('audio').count()).toBe(0);
  expect(errors).toEqual([]); await page.close();
});
test('voz: queda volta sozinha com microfone desligado, renova sem ninguém notar e desiste sem atrapalhar o jogo', async ({ browser }) => {
  test.setTimeout(180_000); const page = await browser.newPage({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true }), r = await room(page), box = page.locator('.online-voice'), talk = box.getByRole('button', { name: 'Ligar microfone' });
  r.on(() => { r.seat(true); r.say({ ok: true, token: 't' + r.asked.length, dura: r.asked.length < 2 ? 0 : 3_600_000 }); }); // o primeiro passe vence logo: renova em um minuto
  await page.clock.install(); await box.getByRole('button', { name: 'Entrar na voz' }).tap(); await talk.tap(); const off = box.getByRole('button', { name: 'Desligar microfone' }); await expect(off).toBeVisible();
  await page.clock.fastForward(61_000); await expect.poll(() => fake(page, v => v.opens.length)).toBe(2); await expect(off).toBeVisible(); expect(await fake(page, v => v.self.audioEnabled)).toBe(true); expect(r.asked).toEqual([true, true]); await expect.poll(async () => { await page.clock.runFor(100); return fake(page, v => v.left); }).toBe(1);
  await fake(page, v => v.kick()); await expect(box).toContainText('Voltando'); await page.clock.fastForward(4000); await expect(talk).toBeVisible(); expect(await fake(page, v => v.self.audioEnabled)).toBe(false);
  // Serviço fora do ar: tenta quatro vezes, com calma, e para.
  const before = r.asked.length; r.on(() => { r.seat(false); r.say({ ok: false, motivo: 'fora' }); }); await fake(page, v => v.kick()); for (let i = 0; i < 6; i++) { await page.clock.fastForward(25_000); await page.waitForTimeout(150); }
  await expect(box.getByRole('button', { name: 'Entrar na voz' })).toBeVisible(); await expect(box).toContainText('A partida continua normal'); expect(r.asked.slice(before).filter(Boolean).length).toBeLessThanOrEqual(4); await expect(page.getByRole('button', { name: 'Estou pronto' })).toBeEnabled();
  r.on(() => r.say({ ok: false, motivo: 'teto' })); await box.getByRole('button', { name: 'Entrar na voz' }).tap(); await expect(box).toContainText('cota grátis'); await page.close();
});
const leave = (page: Page, hidden: boolean) => page.evaluate(value => { Object.defineProperty(document, 'hidden', { configurable: true, value }); document.dispatchEvent(new Event('visibilitychange', { bubbles: true })); }, hidden);
test('voz: quem sai da tela enquanto o microfone ainda está abrindo não fica sendo ouvido', async ({ browser }) => {
  test.setTimeout(150_000); const page = await browser.newPage({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true }), r = await room(page), box = page.locator('.online-voice'), talk = box.getByRole('button', { name: 'Ligar microfone' }), open = () => fake(page, v => v.self.audioEnabled);
  r.on(() => { r.seat(true); r.say({ ok: true, token: 't' + r.asked.length, dura: r.asked.length < 2 ? 0 : 3_600_000 }); });
  await page.clock.install(); await box.getByRole('button', { name: 'Entrar na voz' }).tap(); await talk.tap(); await expect(box.getByRole('button', { name: 'Desligar microfone' })).toBeVisible();
  // A voz renova com o microfone ligado, e a pessoa sai bem na hora em que ele reabre.
  await fake(page, v => { v.hold = true; }); await page.clock.fastForward(61_000); await expect.poll(() => fake(page, v => !!v.release)).toBe(true); await leave(page, true); await fake(page, v => { v.hold = false; v.release!(); v.release = undefined; }); await page.waitForTimeout(300);
  expect(await open(), 'na renovação').toBe(false); await leave(page, false); await expect(talk).toBeVisible();
  // O mesmo no toque, mesmo que ela já tenha voltado quando o celular libera.
  await fake(page, v => { v.hold = true; }); await talk.tap(); await expect.poll(() => fake(page, v => !!v.release)).toBe(true); await leave(page, true); await leave(page, false); await fake(page, v => { v.release!(); }); await page.waitForTimeout(300); expect(await open(), 'no toque').toBe(false); await page.close();
});
test('online: a sala aberta em outra aba para aqui, sem uma derrubar a outra', async ({ browser }) => {
  test.setTimeout(150_000); const page = await browser.newPage({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true }), r = await room(page), title = page.locator('.online-panel h1');
  const before = r.hellos(); r.cut('reconectado'); await expect(title).toHaveText('Jogo aberto em outro lugar'); await page.waitForTimeout(2500); await leave(page, true); await leave(page, false); await page.waitForTimeout(500); expect(r.hellos(), 'não tenta voltar sozinha').toBe(before);
  await page.screenshot({ path: test.info().outputPath('outra-aba.png') }); await page.getByRole('button', { name: 'Jogar aqui' }).tap(); await expect(page.locator('.online-players li')).toHaveCount(3); expect(r.hellos()).toBe(before + 1);
  // No meio da partida também; e queda comum continua voltando sozinha.
  r.play(); await expect(page.locator('#loading')).toHaveAttribute('data-phase', 'aim', { timeout: 60_000 }); r.cut('reconectado'); await expect(title).toBeVisible(); await expect(title).toHaveText('Jogo aberto em outro lugar'); await page.getByRole('button', { name: 'Jogar aqui' }).tap(); await expect(page.locator('section[aria-label="Jogo online"]')).toBeHidden(); await expect(page.locator('#loading')).toHaveAttribute('data-phase', 'aim');
  const now = r.hellos(); r.cut(''); await expect.poll(r.hellos, { timeout: 10_000 }).toBe(now + 1);
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('teco.online.room')!).code); r.cut('reconectado'); await page.getByRole('button', { name: 'Voltar' }).tap(); await expect(page.locator('#menu')).toBeVisible(); expect(await saved(), 'a outra aba ainda precisa da sala guardada').toBe('ABCDEFGH'); await page.close();
});
test('voz: sem o serviço no servidor, nenhum botão aparece', async ({ browser }) => {
  test.setTimeout(120_000); const page = await browser.newPage({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true }); await room(page, { voice: false }); await expect(page.locator('.online-voice')).toBeHidden(); await expect(page.locator('#voice')).toBeHidden(); await page.close();
});
