import { test, expect, type Page } from '@playwright/test';

type Point = { x: number; y: number };
async function finger(page: Page) {
  const touch = await page.context().newCDPSession(page), send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: Point[]) => touch.send('Input.dispatchTouchEvent', { type, touchPoints });
  return { down: (p: Point) => send('touchStart', [p]), move: (p: Point) => send('touchMove', [p]), up: () => send('touchEnd', []) };
}
const state = (page: Page) => page.locator('#loading');
const read = async (page: Page, name: string) => Number(await state(page).getAttribute(`data-${name}`));
/** Um pouco abaixo da burquinha, em cima da mão. */
async function hand(page: Page): Promise<Point> { await expect(state(page)).toHaveAttribute('data-grip', /[1-9]/, { timeout: 20_000 }); const [x, y] = (await state(page).getAttribute('data-grip'))!.split(',').map(Number); return { x: x + 6, y: y + 14 }; }
/** Pega na mão, puxa para trás até a força pedida e solta. */
async function flick(page: Page, power: number) {
  const f = await finger(page), p = await hand(page); await f.down(p); await expect(state(page)).toHaveAttribute('data-phase', 'charge', { timeout: 25_000 });
  for (let d = 30; d < 240; d += 8) { await f.move({ x: p.x, y: p.y + d }); await page.waitForTimeout(30); if (await page.evaluate(() => Number(document.querySelector('.gauge')!.getAttribute('aria-valuenow'))) >= power * 100) break; }
  await page.waitForTimeout(150); await f.up(); await expect(state(page)).not.toHaveAttribute('data-phase', /aim|charge/, { timeout: 25_000 });
}
/** Depois da aposta: os dois ficam com a cartinha que já vem na frente, sem nick. */
async function pick(page: Page) { for (const who of ['Jogador 1', 'Jogador 2']) { await expect(page.locator('#picker h1')).toHaveText(who, { timeout: 25_000 }); await page.locator('#picker .main').tap(); } }
async function open(page: Page, query = '') {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/rua.html?seed=5' + query); await expect(page.locator('#loading')).toHaveAttribute('data-result', 'ok', { timeout: 45_000 });
  // Com o online ligado, a aposta do mesmo aparelho só abre no botão.
  if (!query.includes('debug') && await page.locator('#same-phone').isVisible()) await page.locator('#same-phone').tap();
  return errors;
}
for (const viewport of [{ width: 393, height: 852 }, { width: 852, height: 393 }]) {
  test(`rua: aposta, tira-início e passagem de vez em ${viewport.width}x${viewport.height}`, async ({ browser }) => {
    test.setTimeout(180_000);
    const page = await browser.newPage({ viewport, hasTouch: true, isMobile: true }), errors = await open(page), state = page.locator('#loading');
    // O cartão de abertura cabe na tela, com botões de tamanho tocável.
    const card = (await page.locator('#menu').boundingBox())!; expect(card.y).toBeGreaterThanOrEqual(0); expect(card.y + card.height).toBeLessThanOrEqual(viewport.height);
    // O menu só diz o objetivo; as regras abrem no botão, e a última linha tem de dar para ler
    const rules = page.locator('#rules'), book = page.locator('#rulebook'); await expect(page.locator('#menu p')).toHaveText('Tire as bolinhas do círculo. Quem tirar mais, ganha.'); await expect(book).toBeHidden(); await rules.tap(); await expect(book).toBeVisible(); await expect(rules).toHaveAttribute('aria-expanded', 'true');
    await book.locator('li').last().scrollIntoViewIfNeeded(); await expect(book.locator('li').last()).toBeInViewport({ ratio: 1 }); await rules.tap(); await expect(book).toBeHidden();
    for (const b of await page.locator('[data-stake]').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.locator('[data-stake="4"]').tap(); await pick(page);
    await expect(page.locator('#t0')).toHaveText('0'); await expect(state).toHaveAttribute('data-ring', '8');
    await expect(page.locator('#who')).toHaveText('Jogador 1'); await page.locator('#go').tap(); await expect(state).toHaveAttribute('data-phase', 'aim', { timeout: 25_000 });
    await flick(page, .3);
    await expect(page.locator('#pass')).toBeVisible({ timeout: 60_000 }); await expect(page.locator('#who')).toHaveText('Jogador 2'); await expect(state).toHaveAttribute('data-ring', '8');
    // Menu no meio da partida não perde o jogo.
    await page.locator('#go').tap(); await expect(state).toHaveAttribute('data-phase', 'aim', { timeout: 25_000 });
    await page.locator('#reset').tap(); await expect(page.locator('#menu')).toBeVisible(); await page.locator('#resume').tap(); await expect(state).toHaveAttribute('data-phase', 'aim'); await expect(state).toHaveAttribute('data-shots', '1');
    const boxes = await page.locator('#turn, #points, #force, #stance, #hold, #grip, #gripLeft, nav').evaluateAll(list => list.filter(e => e.getClientRects().length).map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }));
    for (const [l, t, r, b] of boxes) { expect(l).toBeGreaterThanOrEqual(0); expect(t).toBeGreaterThanOrEqual(0); expect(r).toBeLessThanOrEqual(viewport.width); expect(b).toBeLessThanOrEqual(viewport.height); }
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const [a, b] = [boxes[i], boxes[j]]; expect(a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]).toBe(false); }
    expect(errors).toEqual([]); await page.close();
  });
}
test('rua: joga do meio-fio, tira a última e termina a partida', async ({ browser }) => {
  test.setTimeout(150_000);
  const page = await browser.newPage({ viewport: { width: 568, height: 320 }, hasTouch: true, isMobile: true }), errors = await open(page, '&debug'), state = page.locator('#loading');
  // Só resta uma burquinha, perto da borda; a jogadeira está encostada no meio-fio do fundo.
  await page.evaluate(() => { const { match, turn } = (window as unknown as { teco: { match: any; turn: () => void } }).teco; match.phase = 'play'; match.inRing.slice(1).forEach((m: any) => { m.place = 'bag'; }); Object.assign(match.inRing[0], { x: .4, z: -195, radius: 1.5 }); match.rest[0] = { x: 20, z: -317.4 }; match.focus[0] = 3; turn(); });
  await expect(state).toHaveAttribute('data-ring', '1');
  // Tela pequena, tudo à vista de uma vez: nenhum controle cobre outro.
  for (const side of ['left', 'right']) expect(await page.evaluate(side => {
    const edges = [...document.querySelectorAll<HTMLElement>('.edge')], kept = edges.map(e => [e.hidden, e.dataset.side] as const); edges.forEach(e => { e.hidden = false; e.dataset.side = side; });
    const list = [...document.querySelectorAll<HTMLElement>('#turn, #points, #force, #stance, #hold, #firm, .edge, .grip, nav')].filter(e => e.getClientRects().length).map(e => ({ id: e.id || e.tagName, r: e.getBoundingClientRect() }));
    edges.forEach((e, i) => { e.hidden = kept[i][0]; e.dataset.side = kept[i][1]; });
    return [...list.filter(({ r }) => r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight).map(a => a.id + ' fora'), ...list.flatMap((a, i) => list.slice(i + 1).filter(b => a.r.left < b.r.right && b.r.left < a.r.right && a.r.top < b.r.bottom && b.r.top < a.r.bottom).map(b => `${a.id} × ${b.id}`))];
  }, side)).toEqual([]);
  // Com a Mão Firme não há tremor: um teco reto tem de bastar.
  await page.locator('#firm').tap(); await flick(page, 1);
  await expect(page.locator('#end')).toBeVisible({ timeout: 60_000 }); await expect(page.locator('#total')).toHaveText(/ganhou|Empate/); await page.locator('#again').tap(); await expect(page.locator('#pass')).toBeVisible(); await expect(state).toHaveAttribute('data-ring', '6');
  expect(errors).toEqual([]); await page.close();
});
test('rua: Mão Firme aparece cheia, liga no toque, não treme e gasta a barra', async ({ browser }) => {
  test.setTimeout(150_000);
  const page = await browser.newPage({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true }), errors = await open(page, '&debug'), state = page.locator('#loading'), button = page.locator('#firm');
  await page.evaluate(() => { const { match, turn } = (window as unknown as { teco: { match: any; turn: () => void } }).teco; match.phase = 'play'; match.focus[0] = 3; turn(); });
  await expect(button).toBeVisible(); expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44); await expect(page.locator('#hint')).toBeHidden(); await expect(page.locator('#f0 .on')).toHaveCount(3);
  await button.tap(); await expect(button).toHaveAttribute('aria-pressed', 'true'); const aim = Number(await state.getAttribute('data-angle'));
  await flick(page, .95); await expect(state).toHaveAttribute('data-phase', /fly|rest|result|return|pass|aim/, { timeout: 30_000 });
  const last = await page.evaluate(() => (window as unknown as { teco: { match: any } }).teco.match.log.at(-1)); expect(last.firm).toBe(true); expect(Math.abs(last.angle - aim)).toBeLessThan(.002);
  await expect(page.locator('#f0 .on')).toHaveCount(0); expect(errors).toEqual([]); await page.close();
});
test('rua: girar não atira, dá para reduzir e desistir, seta vira para o rival, postura muda', async ({ browser }) => {
  test.setTimeout(150_000);
  const page = await browser.newPage({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true }), errors = await open(page, '&debug'), s = state(page), power = () => page.evaluate(() => Number(document.querySelector('.gauge')!.getAttribute('aria-valuenow')));
  await page.evaluate(() => { const { match, turn } = (window as unknown as { teco: { match: any; turn: () => void } }).teco; match.phase = 'play'; match.rest[1] = { x: 60, z: 20 }; turn(); }); await expect(s).toHaveAttribute('data-phase', 'aim');
  const f = await finger(page), first = await read(page, 'angle');
  // Arrastar o cenário passa de meia-volta e nunca carrega.
  for (let turnBy = 0; turnBy < 3; turnBy++) { await f.down({ x: 370, y: 250 }); for (let x = 370; x >= 20; x -= 50) await f.move({ x, y: 250 }); await f.up(); }
  await expect.poll(() => read(page, 'angle'), { timeout: 20_000 }).toBeGreaterThan(first + Math.PI); await expect(s).toHaveAttribute('data-phase', 'aim'); await expect(s).toHaveAttribute('data-shots', '0');
  await page.locator('#toRing').tap(); await expect.poll(async () => Math.abs(await read(page, 'angle') - first), { timeout: 20_000 }).toBeLessThan(.01);
  await page.locator('#toRival').tap(); await expect.poll(async () => Math.abs(Math.sin(await read(page, 'angle') - Math.atan2(60.3, -20))), { timeout: 20_000 }).toBeLessThan(.01);
  // Pegar, puxar, voltar rápido e parar no meio (a força acompanha), e desistir voltando devagar: rápido seria um empurrão.
  const p = await hand(page); await f.down(p); await expect(s).toHaveAttribute('data-phase', 'charge'); expect(await power()).toBe(0);
  await f.move({ x: p.x, y: p.y + 120 }); await expect.poll(power).toBeGreaterThan(60); const high = await power(); await f.move({ x: p.x, y: p.y + 60 }); await expect.poll(power).toBeLessThan(high - 20); expect(await power()).toBeGreaterThan(10);
  for (let d = 56; d >= 4; d -= 4) { await f.move({ x: p.x, y: p.y + d }); await page.waitForTimeout(40); } await expect.poll(power).toBe(0); await expect(s).toHaveAttribute('data-phase', 'charge'); await expect(page.locator('#hint')).toContainText('desistir'); await f.up(); await expect(s).toHaveAttribute('data-phase', 'aim'); await expect(s).toHaveAttribute('data-shots', '0');
  await page.locator('#high').tap(); await expect(s).toHaveAttribute('data-tall', '1.00', { timeout: 20_000 }); await flick(page, .5); await expect(s).toHaveAttribute('data-shots', '1', { timeout: 20_000 });
  expect(await page.evaluate(() => (window as unknown as { teco: { match: any } }).teco.match.log[0].up)).toBe(true); expect(errors).toEqual([]); await page.close();
});
test('rua: rival empurrado para dentro do círculo fica sabendo e joga da linha', async ({ browser }) => {
  test.setTimeout(150_000);
  const page = await browser.newPage({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true }), errors = await open(page, '&debug'), s = state(page);
  // O rival tem duas ganhas e está ao alcance de um empurrão: quem bate leva as duas e joga de novo; o segundo teco vai para o lado vazio.
  await page.evaluate(() => {
    const { match, turn } = (window as unknown as { teco: { match: any; turn: () => void } }).teco, { ring } = match; match.phase = 'play'; match.inRing.slice(1).forEach((m: any) => { m.place = 'bag'; m.holder = 0; }); Object.assign(match.inRing[0], { x: ring.x + 24, z: ring.z - 12 });
    match.marbles.filter((m: any) => m.place === 'bag').slice(0, 2).forEach((m: any) => { m.holder = 1; m.won = true; });
    match.rest[1] = { x: ring.x, z: ring.z + ring.radius + 4 }; match.rest[0] = { x: ring.x, z: ring.z + ring.radius + 24 }; turn();
    const fire = match.fire.bind(match); let n = 0; match.fire = () => n++ ? fire(Math.PI / 2, .03) : fire(0, .129); // o gesto tem teste próprio; aqui a força é exata
  });
  await flick(page, .15); await expect(page.locator('#message')).toHaveText('Levou 2 do rival!  Rival para dentro  Joga de novo', { timeout: 60_000 }); await expect(s).toHaveAttribute('data-phase', 'aim', { timeout: 25_000 });
  await flick(page, .15); await expect(page.locator('#pass')).toBeVisible({ timeout: 60_000 }); await expect(page.locator('#why')).toContainText('levou 2 de você antes de errar. Ele empurrou sua jogadeira para dentro.'); await expect(page.locator('#why')).toContainText('trás da linha'); await expect(s).toHaveAttribute('data-ring', '1');
  expect(errors).toEqual([]); await page.close();
});
for (const viewport of [{ width: 393, height: 852 }, { width: 852, height: 393 }]) {
  test(`rua: puxar o dedão e empurrar atira com o dedo ainda na tela em ${viewport.width}x${viewport.height}`, async ({ browser }) => {
    test.setTimeout(150_000);
    const page = await browser.newPage({ viewport, hasTouch: true, isMobile: true }), errors = await open(page, '&debug'), s = state(page), touch = await page.context().newCDPSession(page);
    await page.evaluate(() => { const { match, turn } = (window as unknown as { teco: { match: any; turn: () => void } }).teco; match.phase = 'play'; turn(); }); await expect(s).toHaveAttribute('data-phase', 'aim');
    // Horários explícitos: a velocidade do dedo não depende da rapidez desta máquina. Deitado, a pega é o botão da direita.
    const start = Date.now() / 1000, landscape = viewport.width > viewport.height, box = await page.locator('#grip').boundingBox(), p = landscape ? { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 } : await hand(page);
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', ms: number, back = 0) => touch.send('Input.dispatchTouchEvent', { type, timestamp: start + ms / 1000, touchPoints: type === 'touchEnd' ? [] : [{ x: p.x, y: p.y + back }] });
    await send('touchStart', 0); await Promise.all([80, 160, 240, 320, 400, 560, 640].map(t => send('touchMove', t, Math.min(80, t / 4))));
    await expect(s).toHaveAttribute('data-phase', 'charge'); await page.waitForTimeout(1500); const armed = await page.evaluate(() => Number(document.querySelector('.gauge')!.getAttribute('aria-valuenow'))) / 100; expect(armed).toBeGreaterThan(.3);
    await Promise.all([80, 50, 20, -10, -40].map((back, i) => send('touchMove', 656 + i * 16, back)));
    await expect(s).toHaveAttribute('data-shots', '1', { timeout: 25_000 }); await send('touchEnd', 900);
    expect(Math.abs(await page.evaluate(() => (window as unknown as { teco: { match: any } }).teco.match.log[0].power) - armed)).toBeLessThan(.03); expect(errors).toEqual([]); await page.close();
  });
}
test('rua: escolher a pegada, trocar o lado da curva e atirar com ela', async ({ browser }) => {
  test.setTimeout(150_000);
  const page = await browser.newPage({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true }), errors = await open(page, '&debug'), s = state(page), pick = (name: string) => page.locator(`[data-hold=${name}]`);
  await page.evaluate(() => { const { match, turn } = (window as unknown as { teco: { match: any; turn: () => void } }).teco; match.phase = 'play'; turn(); }); await expect(s).toHaveAttribute('data-phase', 'aim');
  for (const name of ['reto', 'volta', 'curva']) expect((await pick(name).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await expect(pick('reto')).toHaveAttribute('aria-pressed', 'true'); await pick('volta').tap(); await expect(pick('volta')).toHaveAttribute('aria-pressed', 'true'); await expect(pick('reto')).toHaveAttribute('aria-pressed', 'false'); await expect(s).toHaveAttribute('data-hand', 'volta', { timeout: 45_000 });
  await pick('curva').tap(); await expect(pick('curva')).toHaveText('Curva →'); await pick('curva').tap(); await expect(pick('curva')).toHaveText('← Curva'); await expect(page.locator('#hint')).toContainText('esquerda'); await expect(s).toHaveAttribute('data-hand', 'curva', { timeout: 45_000 });
  for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowUp'); await page.keyboard.press('Space'); await expect(s).toHaveAttribute('data-shots', '1', { timeout: 25_000 });
  expect(await page.evaluate(() => (window as unknown as { teco: { match: any } }).teco.match.log[0].grip)).toBe('esquerda'); expect(errors).toEqual([]); await page.close();
});
test('rua: roubou e depois errou: o cartão conta ao outro o que ele perdeu; rival sem ganhas não rende nada, com aviso', async ({ browser }) => {
  test.setTimeout(150_000);
  const page = await browser.newPage({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true }), errors = await open(page, '&debug'), s = state(page);
  // A jogadeira rival fica entre a mão e o círculo, que é para onde a mira começa apontada.
  const setup = (rich: boolean) => page.evaluate(rich => {
    const { match, turn } = (window as unknown as { teco: { match: any; turn: () => void } }).teco, { ring } = match, own = match.marbles.at(-1); own.place = 'bag'; match.phase = 'play'; match.who = 0; match.marbles.forEach((m: any) => { m.won = false; }); Object.assign(own, { holder: 1, won: rich });
    match.rest[0] = { x: ring.x, z: ring.z + 160 }; match.rest[1] = { x: ring.x, z: ring.z + 130 }; turn();
  }, rich);
  const shoot = async (ups: number, lefts = 0) => { await expect(s).toHaveAttribute('data-phase', 'aim', { timeout: 25_000 }); for (let i = 0; i < lefts; i++) await page.keyboard.press('ArrowLeft'); for (let i = 0; i < ups; i++) await page.keyboard.press('ArrowUp'); await page.keyboard.press(' '); };
  await setup(true); await shoot(5); await expect(page.locator('#message')).toContainText('Levou 1 do rival!', { timeout: 60_000 }); await shoot(2, 50);
  await expect(page.locator('#pass')).toBeVisible({ timeout: 60_000 }); await expect(page.locator('#why')).toContainText('Jogador 1 levou 1 de você antes de errar.'); await page.locator('#go').tap(); await expect(s).toHaveAttribute('data-phase', 'aim', { timeout: 25_000 });
  await setup(false); await shoot(5); await expect(page.locator('#message')).toHaveText('O rival não tinha nada para levar', { timeout: 60_000 });
  await expect(page.locator('#why')).toContainText('Jogador 1 não tirou nenhuma.', { timeout: 60_000 }); expect(errors).toEqual([]); await page.close();
});
test('rua: acabou o tempo, o teco da vez é o último e ganha quem tem mais; o menu segura o relógio', async ({ browser }) => {
  test.setTimeout(150_000);
  const page = await browser.newPage({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true }), errors = await open(page, '&debug&tempo=6'), s = state(page), clock = page.locator('#clock');
  await page.locator('[data-stake="3"]').tap(); await pick(page); await page.locator('#go').tap(); await expect(s).toHaveAttribute('data-phase', 'aim', { timeout: 25_000 }); await page.waitForTimeout(1500); await expect(clock).toHaveText('0:06'); // no tira-início não corre
  await page.evaluate(() => { const { match, turn } = (window as unknown as { teco: { match: any; turn: () => void } }).teco; match.phase = 'play'; match.who = 0; Object.assign(match.marbles.at(-1), { place: 'bag', holder: 0, won: true }); match.rest[0] = { x: 70, z: -60 }; turn(); });
  await expect(clock).not.toHaveText('0:06'); await page.locator('#reset').tap(); const held = await clock.textContent(); await page.waitForTimeout(1500); await expect(clock).toHaveText(held!); await page.locator('#resume').tap();
  await expect(page.locator('#message')).toHaveText('Tempo! Último teco', { timeout: 20_000 }); await expect(clock).toHaveText('0:00'); await expect(s).toHaveAttribute('data-phase', 'aim');
  for (let i = 0; i < 45; i++) await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowUp'); await page.keyboard.press(' ');
  await expect(page.locator('#end')).toBeVisible({ timeout: 60_000 }); await expect(page.locator('#total')).toHaveText('Jogador 1 ganhou!'); await expect(page.locator('#summary')).toContainText('Acabou o tempo. Saquinhos: Jogador 1 6, Jogador 2 4.');
  await page.locator('#again').tap(); await expect(clock).toHaveText('0:06'); expect(errors).toEqual([]); await page.close();
});
test('rua: um teco com os efeitos de imagem desligados, sem erro', async ({ browser }) => {
  test.setTimeout(150_000);
  const page = await browser.newPage({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true }), errors = await open(page, '&debug&fx=nada');
  await page.locator('[data-stake="3"]').tap(); await pick(page); await page.locator('#go').tap(); await expect(state(page)).toHaveAttribute('data-phase', 'aim', { timeout: 25_000 }); await flick(page, .6);
  await expect(state(page)).toHaveAttribute('data-shots', '1', { timeout: 60_000 }); await expect(page.locator('#pass')).toBeVisible({ timeout: 60_000 }); expect(errors).toEqual([]); await page.close();
});

/** Tudo o que se toca ou lê na tela de escolha está inteiro e sem cobrir outro; a cartinha da frente cabe na altura. */
const pickerFaults = (page: Page) => page.evaluate(() => {
  const root = document.querySelector('#picker')!, list = [...root.querySelectorAll<HTMLElement>('header, .nick, .frase, .fila, .main')].map(e => ({ id: e.className || e.tagName, r: e.getBoundingClientRect(), wide: e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1 })), card = root.querySelector('.agora')!.getBoundingClientRect(), stage = root.querySelector('.palco')!.getBoundingClientRect();
  return [...list.filter(({ r }) => r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight).map(a => `${a.id} fora`), ...list.filter(a => a.wide).map(a => `${a.id} cortado`), ...(card.left < stage.left || card.right > stage.right || card.top < stage.top || card.bottom > stage.bottom ? ['cartinha cortada'] : []),
    ...[...list, { id: 'cartinha', r: card }].flatMap((a, i, all) => all.slice(i + 1).filter(b => a.r.left < b.r.right - .5 && b.r.left < a.r.right - .5 && a.r.top < b.r.bottom - .5 && b.r.top < a.r.bottom - .5).map(b => `${a.id} × ${b.id}`)),
    ...[...root.querySelectorAll<HTMLElement>('button, input')].filter(b => b.offsetParent && getComputedStyle(b).visibility !== 'hidden' && (b.offsetWidth < 44 || b.offsetHeight < 44)).map(b => `${b.className || b.getAttribute('aria-label')} pequeno: ${b.offsetWidth}x${b.offsetHeight}`)];
});
const settled = (page: Page) => page.waitForFunction(() => /translate3d\(0(\.00)?px/.test((document.querySelector('.agora') as HTMLElement).style.transform), null, { timeout: 25_000 });
for (const viewport of [{ width: 393, height: 852 }, { width: 852, height: 393 }, { width: 568, height: 320 }]) {
  test(`rua: nick e cartinha de cada um, placar com os nomes e atalho da última vez em ${viewport.width}x${viewport.height}`, async ({ browser }) => {
    test.setTimeout(240_000);
    const page = await browser.newPage({ viewport, hasTouch: true, isMobile: true }), errors = await open(page, '&debug'), s = state(page), picker = page.locator('#picker'), title = picker.locator('h1'), nick = picker.locator('.nick input'), go = picker.locator('.main');
    await expect(page.locator('#last')).toBeHidden(); await page.locator('[data-stake="3"]').tap(); await expect(title).toHaveText('Jogador 1', { timeout: 25_000 }); await expect(picker).toHaveAttribute('data-card', 'tradicional'); await settled(page); expect(await pickerFaults(page)).toEqual([]);
    // Arrastar para o lado troca de cartinha; o botão também.
    const box = (await picker.locator('.agora').boundingBox())!, f = await finger(page), y = box.y + box.height * .8; await f.down({ x: box.x + box.width * .7, y }); for (let i = 1; i <= 8; i++) await f.move({ x: box.x + box.width * (.7 - i * .08), y }); await f.up();
    await expect(picker).toHaveAttribute('data-card', 'olho'); await picker.locator('[data-to=right]').tap(); await expect(picker).toHaveAttribute('data-card', 'leitosa');
    await nick.fill('Vini'); await nick.press('Enter'); await settled(page); expect(await pickerFaults(page)).toEqual([]); await go.tap();
    // Voltar leva ao primeiro sem perder o que ele pôs.
    await expect(title).toHaveText('Jogador 2'); await picker.locator('.volta').tap(); await expect(title).toHaveText('Jogador 1'); await expect(nick).toHaveValue('Vini'); await expect(picker).toHaveAttribute('data-card', 'leitosa'); await go.tap();
    await expect(title).toHaveText('Jogador 2'); await nick.fill('Duda'); await picker.getByRole('button', { name: 'Leitosa', exact: true }).tap(); await expect(picker.locator('.frase')).toContainText('a sua vai na cor reserva'); await settled(page); expect(await pickerFaults(page)).toEqual([]); await go.tap();
    await expect(picker).toBeHidden(); await expect(page.locator('#who')).toHaveText('Vini'); await expect(page.locator('#points .who')).toHaveText(['Vini', 'Duda']); expect(await page.evaluate(() => (window as unknown as { teco: { match: any } }).teco.match.kit)).toEqual(['leitosa', 'leitosa']);
    // A mesma jogadeira, mas dá para saber de quem é: cores diferentes e um aro na do segundo.
    const balls = await page.locator('#points .ball').evaluateAll(list => list.map(e => { const c = getComputedStyle(e); return [c.getPropertyValue('--mine'), c.outlineStyle]; })); expect(balls[0][0]).not.toBe(balls[1][0]); expect(balls.map(b => b[1])).toEqual(['none', 'solid']);
    await page.locator('#go').tap(); await expect(s).toHaveAttribute('data-phase', 'aim', { timeout: 25_000 }); await expect(page.locator('#name')).toHaveText('Vini'); await page.evaluate(() => { const { match } = (window as unknown as { teco: { match: any } }).teco; match.phase = 'play'; });
    await page.keyboard.press('ArrowUp'); await page.keyboard.press(' '); await expect(page.locator('#pass')).toBeVisible({ timeout: 60_000 }); await expect(page.locator('#who')).toHaveText('Duda'); await expect(page.locator('#why')).toContainText('Vini não tirou nenhuma.');
    // Fim com os nomes, e revanche sem perguntar de novo.
    await page.evaluate(() => { const { match } = (window as unknown as { teco: { match: any } }).teco; match.inRing.slice(1).forEach((m: any) => { m.place = 'bag'; }); Object.assign(match.inRing[0], { x: match.ring.x, z: match.ring.z + match.ring.radius - 2, radius: 1.5 }); match.rest[1] = { x: match.ring.x + 60, z: match.ring.z + match.ring.radius - 2 }; match.rest[0] = null; match.focus[1] = 3; });
    await page.locator('#go').tap(); await expect(s).toHaveAttribute('data-phase', 'aim', { timeout: 25_000 }); await page.evaluate(() => { const { match } = (window as unknown as { teco: { match: any } }).teco, fire = match.fire.bind(match), t = match.inRing[0], r = match.rest[1]; match.fire = () => fire(Math.atan2(t.x - r.x, r.z - t.z), .7, true); });
    await page.keyboard.press('ArrowUp'); await page.keyboard.press(' '); await expect(page.locator('#end')).toBeVisible({ timeout: 60_000 }); await expect(page.locator('#total')).toHaveText(/^(Vini|Duda) ganhou!$|^Empate!$/); await expect(page.locator('#summary')).toContainText(/Vini: \d+ burquinhas?\. Duda: \d+ burquinhas?\./);
    await page.locator('#again').tap(); await expect(page.locator('#pass')).toBeVisible(); await expect(picker).toBeHidden(); await expect(page.locator('#points .who')).toHaveText(['Vini', 'Duda']);
    // Ao abrir de novo, um toque leva direto à partida com o que foi usado.
    await page.reload(); await expect(s).toHaveAttribute('data-result', 'ok', { timeout: 45_000 }); const last = page.locator('#last'); await expect(last).toContainText('Vini e Duda, 3 cada'); expect((await last.boundingBox())!.height).toBeGreaterThanOrEqual(44); const menu = (await page.locator('#menu').boundingBox())!; expect(menu.y).toBeGreaterThanOrEqual(0); expect(menu.y + menu.height).toBeLessThanOrEqual(viewport.height);
    expect((await last.boundingBox())!.y + (await last.boundingBox())!.height).toBeLessThanOrEqual(menu.y + menu.height); await last.tap(); await expect(picker).toBeHidden(); await expect(page.locator('#who')).toHaveText('Vini'); expect(await page.evaluate(() => (window as unknown as { teco: { match: any } }).teco.match.kit)).toEqual(['leitosa', 'leitosa']);
    expect(errors).toEqual([]); await page.close();
  });
}
test('rua: suprema trancada aparece mas não joga; com as vitórias do nick, destranca e vai para a partida', async ({ browser }) => {
  test.setTimeout(150_000);
  const page = await browser.newPage({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true }), errors = await open(page, '&debug'), picker = page.locator('#picker'), go = picker.locator('.main');
  await page.locator('[data-stake="3"]').tap(); await expect(picker).toBeVisible({ timeout: 25_000 }); await picker.getByRole('button', { name: 'Leitosa', exact: true }).tap();
  for (const [name, id, wins] of [['Boitatá', 'boitata', 3], ['Boca da Noite', 'boca', 7], ['Trovoada', 'trovoada', 15]] as const) {
    await picker.getByRole('button', { name: `${name}, bloqueada` }).tap(); await expect(picker).toHaveAttribute('data-card', id); await expect(go).toBeDisabled(); await expect(go).toHaveText('Bloqueada'); await expect(picker.locator('.frase')).toContainText(`Libera com ${wins} vitórias: faltam ${wins}.`);
    await expect(picker.locator('.agora svg')).toHaveAttribute('aria-label', `${name}, bloqueada. Libera com ${wins} vitórias.`); expect(await picker.locator('.agora svg').textContent()).toMatch(/\?\?/); expect(await picker.locator('.agora svg').textContent()).not.toMatch(/80/);
    // Nem com o botão destravado à força.
    await go.evaluate((b: HTMLButtonElement) => { b.disabled = false; b.click(); }); await expect(picker.locator('h1')).toHaveText('Jogador 1');
  }
  // O fogo se mexe na carta da frente, e fica parado para quem pede menos movimento no aparelho.
  const shot = async () => { const { x, y, width, height } = (await picker.locator('.agora').boundingBox())!; return (await page.screenshot({ clip: { x: x + width * .1, y: y + height * .2, width: width * .5, height: height * .3 } })).toString('base64'); }; await settled(page);
  const lit = await shot(); await page.waitForTimeout(600); expect(await shot()).not.toBe(lit); await page.emulateMedia({ reducedMotion: 'reduce' }); await page.waitForTimeout(600); const still = await shot(); await page.waitForTimeout(600); expect(await shot()).toBe(still);
  // Mexer no que está guardado também não libera, e o aparelho não quebra com lixo guardado.
  await page.evaluate(() => localStorage.setItem('teco.jogadores', JSON.stringify({ stake: 3, people: [{ nick: 'Vini', shooter: 'boitata' }, null] }))); await page.reload(); await expect(state(page)).toHaveAttribute('data-result', 'ok', { timeout: 45_000 });
  await page.locator('#last').tap(); expect(await page.evaluate(() => (window as unknown as { teco: { match: any } }).teco.match.kit)).toEqual(['tradicional', 'tradicional']); await page.evaluate(() => localStorage.setItem('teco.jogadores', '{quebrado')); await page.reload(); await expect(state(page)).toHaveAttribute('data-result', 'ok', { timeout: 45_000 }); await expect(page.locator('#last')).toBeHidden();
  // Quem tem sete vitórias joga com as duas primeiras; outro nick, na mesma tela, volta a ver tudo trancado.
  await page.evaluate(() => localStorage.setItem('teco.saquinhos', JSON.stringify([{ name: 'Vini', marbles: 9, wins: 7 }]))); await page.locator('[data-stake="7"]').tap(); await expect(picker).toBeVisible({ timeout: 25_000 }); const nick = picker.locator('.nick input');
  await nick.fill('vini'); await expect(picker.locator('.saquinho')).toHaveText('9'); await expect(picker.getByRole('button', { name: 'Trovoada, bloqueada' })).toBeVisible(); await picker.getByRole('button', { name: 'Boca da Noite', exact: true }).tap(); await expect(go).toBeEnabled(); await expect(picker.locator('.agora svg')).toHaveAttribute('aria-label', /^Boca da Noite, nota 80\./);
  await nick.fill('Bia'); await expect(go).toBeDisabled(); await expect(picker.locator('.saquinho')).toHaveText('5'); await nick.fill('Vini'); await expect(go).toBeEnabled(); await settled(page); expect(await pickerFaults(page)).toEqual([]); await go.tap(); await nick.fill('Bia'); await go.tap();
  expect(await page.evaluate(() => (window as unknown as { teco: { match: any } }).teco.match.kit)).toEqual(['boca', 'leitosa']); await expect(page.locator('#why')).toContainText('Valem 5 de cada um: é o que Bia tem.'); await expect(state(page)).toHaveAttribute('data-ring', '10');
  expect(errors).toEqual([]); await page.close();
});
test('rua: página do dono dá burquinhas; com alguém zerado o jogo é amistoso', async ({ browser }) => {
  test.setTimeout(150_000);
  const page = await browser.newPage({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true }), errors = await open(page, '&debug&dono=aparelho'), owner = page.locator('#owner'), nick = page.locator('#picker .nick input'), go = page.locator('#picker .main');
  await expect(owner).toBeVisible(); await owner.locator('input').fill('Vini'); await owner.getByRole('button', { name: 'Pôr na lista' }).tap(); await owner.locator('input').fill('Bia'); await owner.getByRole('button', { name: 'Pôr na lista' }).tap(); await owner.getByRole('button', { name: 'Dar 5 para todos' }).tap(); await owner.getByRole('button', { name: 'Dar 1 para Vini' }).tap();
  await expect(owner.locator('.saco b')).toHaveText(['11', '10']); for (const b of await owner.locator('button').all()) { const r = (await b.boundingBox())!; expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(44); expect(r.x + r.width).toBeLessThanOrEqual(393); }
  for (let i = 0; i < 10; i++) await owner.getByRole('button', { name: 'Tirar 1 de Bia' }).tap(); await owner.getByRole('button', { name: 'Pronto' }).tap(); await expect(owner).toHaveCount(0);
  await page.locator('[data-stake="3"]').tap(); await expect(nick).toBeVisible({ timeout: 25_000 }); await nick.fill('Vini'); await go.tap(); await nick.fill('Bia'); await expect(page.locator('.saquinho')).toHaveText('0'); await go.tap();
  await expect(page.locator('#why')).toContainText('Amistoso: Bia está sem burquinhas e ganha 5 amanhã.'); await expect(state(page)).toHaveAttribute('data-ring', '6'); expect(errors).toEqual([]); await page.close();
});
test('rua: nick estranho vira texto comum, cortado, e cabe no placar', async ({ browser }) => {
  test.setTimeout(150_000);
  const page = await browser.newPage({ viewport: { width: 568, height: 320 }, hasTouch: true, isMobile: true }), errors = await open(page), picker = page.locator('#picker'), nick = picker.locator('.nick input'), go = picker.locator('.main');
  await page.locator('[data-stake="3"]').tap(); await expect(picker).toBeVisible({ timeout: 25_000 }); await nick.fill('<b>oi</b><img src=x onerror=alert(1)>'); await expect(nick).toHaveValue('<b>oi</b><im'); await expect(picker.locator('.agora svg')).toContainText('<b>oi</b><im'); expect(await picker.locator('b, img').count()).toBe(0); await go.tap();
  await nick.fill('W'.repeat(30)); await expect(nick).toHaveValue('W'.repeat(12)); await picker.getByRole('button', { name: 'Tradicional', exact: true }).tap(); await settled(page); expect(await pickerFaults(page)).toEqual([]); await go.tap(); await expect(page.locator('#who')).toHaveText('<b>oi</b><im'); expect(await page.locator('#who > *, #points .who > *').count()).toBe(0);
  const fits = async () => { const innerSize = page.viewportSize()!; await expect(page.locator('#points .who')).toHaveCount(2); const boxes = await page.locator('#turn, #points, #hold, #stance, nav').evaluateAll(list => list.map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })); for (const [l, t, r, b] of boxes) expect(l >= 0 && t >= 0 && r <= innerSize.width && b <= innerSize.height).toBe(true); for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const [a, b] = [boxes[i], boxes[j]]; expect(a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]).toBe(false); } const card = (await page.locator('#pass').boundingBox())!; expect(card.x >= 0 && card.x + card.width <= innerSize.width).toBe(true); }; await fits();
  for (const [width, height] of [[360, 640], [568, 320]]) { await page.setViewportSize({ width, height }); await page.waitForTimeout(400); await fits(); }
  // Emoji composto conta uma letra; só espaços e sinais invisíveis é o mesmo que vazio; dois iguais ganham número.
  await page.locator('#reset').tap({ force: true }); await page.locator('[data-stake="3"]').tap(); await nick.fill('👨‍👩‍👧'.repeat(20)); await expect(nick).toHaveValue('👨‍👩‍👧'.repeat(12)); await go.tap(); await nick.fill('  \u202e\u200b '); await go.tap(); await expect(page.locator('#points .who')).toHaveText(['👨‍👩‍👧'.repeat(12), 'Jogador 2']); await fits();
  await page.locator('#reset').tap({ force: true }); await page.locator('[data-stake="3"]').tap(); await nick.fill('Vini'); await go.tap(); await nick.fill('vini'); await go.tap(); await expect(page.locator('#points .who')).toHaveText(['Vini', 'vini 2']); expect(errors).toEqual([]); await page.close();
});
test('rua: o funk começa no primeiro toque, recua no teco e tem botão próprio, que fica guardado', async ({ browser }) => {
  test.setTimeout(150_000);
  const page = await browser.newPage({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true }), errors = await open(page, '&debug'), button = page.locator('#music');
  const music = () => page.evaluate(() => { const { song, loop, ...s } = (window as unknown as { teco: { music(): { song?: AudioBuffer; loop: [number, number]; dip: number; level: number; context?: string } } }).teco.music(); return { ...s, ready: !!song }; });
  await page.evaluate(() => (window as unknown as { teco: { turn(): void } }).teco.turn()); expect((await music()).ready).toBe(false); await expect(button).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#high').tap(); await expect.poll(async () => (await music()).ready, { timeout: 30_000 }).toBe(true); expect((await music()).context).toBe('running');
  // a volta inteira cabe no arquivo, não estoura, não tem silêncio e, na emenda, o que vem depois do fim é igual ao que vem depois do começo
  const sound = await page.evaluate(() => { const { song, loop: [from, length] } = (window as unknown as { teco: { music(): { song: AudioBuffer; loop: [number, number] } } }).teco.music(), x = song.getChannelData(0), rate = song.sampleRate, a = Math.round(from * rate), n = Math.round(length * rate), w = Math.round(.2 * rate); let peak = 0, quiet = 1, ab = 0, aa = 0, bb = 0;
    for (const v of x) peak = Math.max(peak, Math.abs(v)); for (let i = a; i + rate <= a + n; i += rate) { let e = 0; for (let j = 0; j < rate; j++) e += x[i + j] ** 2; quiet = Math.min(quiet, Math.sqrt(e / rate)); } for (let i = 0; i < w; i++) { ab += x[a + i] * x[a + n + i]; aa += x[a + i] ** 2; bb += x[a + n + i] ** 2; }
    return { spare: song.duration - from - length, exact: Math.abs(length * rate - n), peak, quiet, seam: ab / Math.sqrt(aa * bb) }; });
  expect(sound.spare).toBeGreaterThan(.2); expect(sound.exact).toBeLessThan(1e-6); expect(sound.peak).toBeLessThan(1.05); expect(sound.quiet).toBeGreaterThan(.02); expect(sound.seam).toBeGreaterThan(.98);
  // o recuo começa quando a bolinha sai e dura poucos segundos: anota o menor volume, para máquina lenta não olhar cedo nem tarde
  await page.evaluate(() => { const w = window as unknown as { teco: { music(): { dip: number } }; low: number }; w.low = 1; setInterval(() => { w.low = Math.min(w.low, w.teco.music().dip); }, 50); });
  await flick(page, .5); await expect.poll(() => page.evaluate(() => (window as unknown as { low: number }).low), { timeout: 15_000 }).toBeLessThan(.3); await expect.poll(async () => (await music()).dip, { timeout: 30_000 }).toBeGreaterThan(.9);
  const background = (hidden: boolean) => page.evaluate(h => { Object.defineProperty(document, 'hidden', { configurable: true, value: h }); document.dispatchEvent(new Event('visibilitychange', { bubbles: true })); }, hidden);
  await background(true); await expect.poll(async () => (await music()).level).toBeLessThan(.01); await background(false); await expect.poll(async () => (await music()).level).toBeGreaterThan(.9);
  await button.tap(); await expect(button).toHaveAttribute('aria-pressed', 'false'); await expect.poll(async () => (await music()).level).toBeLessThan(.01); await expect(page.locator('#sound')).toHaveAttribute('aria-pressed', 'true');
  await page.reload(); await expect(page.locator('#loading')).toHaveAttribute('data-result', 'ok', { timeout: 45_000 }); await expect(button).toHaveAttribute('aria-pressed', 'false'); expect(errors).toEqual([]); await page.close();
});
test('rua: a guarda da página barra script de fora e conversa com outro endereço; tentar de novo recarrega', async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await browser.newPage({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true }), errors = await open(page); expect(errors).toEqual([]);
  const result = await page.evaluate(async () => {
    const w = window as unknown as Record<string, unknown>, s = document.createElement('script'); s.textContent = 'window.invadiu=1'; document.body.append(s); const b = document.createElement('button'); b.setAttribute('onclick', 'window.invadiu=2'); document.body.append(b); b.click(); b.remove();
    return { ran: w.invadiu, out: await fetch('https://example.com/').then(() => 'saiu', () => 'barrado') };
  });
  expect(result).toEqual({ ran: undefined, out: 'barrado' });
  await page.evaluate(() => { (window as unknown as { tecoFail(t: string): void }).tecoFail('teste'); (window as unknown as { antes: boolean }).antes = true; }); await page.locator('#retry').click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { antes?: boolean }).antes).catch(() => true), { timeout: 30_000 }).toBeUndefined(); await page.close();
});
test('rua: sem internet na hora da música o jogo segue, e ela chega num toque depois', async ({ browser }) => {
  test.setTimeout(120_000); const page = await browser.newPage({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true }); let asked = 0;
  await page.route('**/musica-*.mp3', r => ++asked === 1 ? r.abort() : r.continue());
  await open(page, '&debug'); const ready = () => page.evaluate(() => !!(window as unknown as { teco: { music(): { song?: AudioBuffer } } }).teco.music().song); expect(asked).toBe(0);
  await page.locator('#sound').tap(); await expect.poll(() => asked, { timeout: 15_000 }).toBe(1); await page.locator('#sound').tap(); await page.waitForTimeout(8500); expect(await ready()).toBe(false);
  await page.touchscreen.tap(196, 8); await expect.poll(ready, { timeout: 20_000 }).toBe(true); expect(asked).toBe(2); await page.close();
});
test('rua: aviso de internet só para arquivo do jogo, não para script de fora bloqueado pela guarda', async ({ page, baseURL }) => {
  const shown = async () => page.evaluate(() => (window as unknown as { telas: string[] }).telas);
  await page.addInitScript(() => { const w = window as unknown as { telas: string[] }; w.telas = []; addEventListener('DOMContentLoaded', () => { const box = document.getElementById('loading')!, note = () => { if (box.dataset.result) w.telas.push(box.dataset.result); }; note(); new MutationObserver(note).observe(box, { attributes: true, attributeFilter: ['data-result'] }); }); });
  // a prévia da Vercel acrescenta a barra de comentários dela
  await page.route('**/rua.html*', async r => { const answer = await r.fetch(); await r.fulfill({ response: answer, body: (await answer.text()).replace('</body>', '<script src="https://vercel.live/_next-live/feedback/feedback.js"></script></body>') }); });
  await page.goto(`${baseURL}/rua.html`); await expect(page.locator('#loading')).toHaveAttribute('data-result', 'ok', { timeout: 60_000 }); expect(await shown()).toEqual(['ok']);
  await page.route('**/assets/rua-*.js', r => r.abort()); await page.goto(`${baseURL}/rua.html?de-novo`); await expect(page.locator('#loading')).toHaveAttribute('data-result', 'error'); await expect(page.locator('#loading')).toContainText('A internet falhou'); await expect(page.locator('#retry')).toBeVisible();
});
test('rua: vai para a tela inicial com ícone próprio e em tela cheia', async ({ page, baseURL }) => {
  const errors: string[] = []; page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); await page.goto(`${baseURL}/rua.html`); await expect(page.locator('#loading')).toHaveAttribute('data-result', 'ok', { timeout: 60_000 });
  const cdp = await page.context().newCDPSession(page), { url, errors: wrong } = await cdp.send('Page.getAppManifest'); expect(url).toContain('/app.webmanifest'); expect(wrong).toEqual([]);
  const size = (src: string) => page.evaluate(async s => { const i = new Image(); i.src = s; await i.decode(); return `${i.naturalWidth}x${i.naturalHeight}`; }, src), app = await page.evaluate(async () => (await fetch('/app.webmanifest')).json());
  expect(app).toMatchObject({ start_url: '/rua.html', display: 'fullscreen', short_name: 'Teco' }); for (const { src, sizes } of app.icons) expect(await size(src)).toBe(sizes);
  expect(await size((await page.locator('link[rel="apple-touch-icon"]').getAttribute('href'))!)).toBe('180x180'); await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute('content', 'yes'); expect(errors).toEqual([]);
});
