import { test, expect, type Page } from '@playwright/test';

/** Toque real: segura até a força pedida, com ou sem arrasto, e solta. */
async function flick(page: Page, x: number, y: number, power: number, drag = 0) {
  const touch = await page.context().newCDPSession(page), state = page.locator('#loading');
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: { x: number; y: number }[]) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  await send('touchStart', [{ x, y }]); await expect(state).toHaveAttribute('data-phase', 'charge', { timeout: 25_000 });
  if (drag) { const first = Number(await state.getAttribute('data-angle')); await send('touchMove', [{ x: x + drag, y }]); await expect.poll(async () => Number(await state.getAttribute('data-angle')), { timeout: 25_000 }).toBeGreaterThan(first + .03); await send('touchMove', [{ x, y }]); }
  await expect.poll(async () => Number(await state.getAttribute('data-power')), { timeout: 25_000 }).toBeGreaterThan(power);
  await send('touchEnd', []);
}
async function open(page: Page, query = '') {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/rua.html?seed=5' + query); await expect(page.locator('#loading')).toHaveAttribute('data-result', 'ok', { timeout: 45_000 }); return errors;
}
for (const viewport of [{ width: 393, height: 852 }, { width: 852, height: 393 }]) {
  test(`rua: aposta, tira-início e passagem de vez em ${viewport.width}x${viewport.height}`, async ({ browser }) => {
    test.setTimeout(180_000);
    const page = await browser.newPage({ viewport, hasTouch: true, isMobile: true }), errors = await open(page), state = page.locator('#loading'), x = viewport.width / 2, y = viewport.height * .6;
    // O cartão de abertura cabe na tela, com botões de tamanho tocável.
    const card = (await page.locator('#menu').boundingBox())!; expect(card.y).toBeGreaterThanOrEqual(0); expect(card.y + card.height).toBeLessThanOrEqual(viewport.height);
    for (const b of await page.locator('[data-stake]').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.locator('[data-stake="4"]').tap(); await expect(page.locator('#t0')).toHaveText('3'); await expect(state).toHaveAttribute('data-ring', '8');
    await expect(page.locator('#who')).toHaveText('Jogador 1'); await page.locator('#go').tap(); await expect(state).toHaveAttribute('data-phase', 'aim', { timeout: 25_000 });
    await flick(page, x, y, .3, 60);
    await expect(page.locator('#pass')).toBeVisible({ timeout: 60_000 }); await expect(page.locator('#who')).toHaveText('Jogador 2'); await expect(state).toHaveAttribute('data-ring', '8');
    // Menu no meio da partida não perde o jogo.
    await page.locator('#go').tap(); await expect(state).toHaveAttribute('data-phase', 'aim', { timeout: 25_000 });
    await page.locator('#reset').tap(); await expect(page.locator('#menu')).toBeVisible(); await page.locator('#resume').tap(); await expect(state).toHaveAttribute('data-phase', 'aim'); await expect(state).toHaveAttribute('data-shots', '1');
    const boxes = await page.locator('#turn, #points, #force, nav').evaluateAll(list => list.map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }));
    for (const [l, t, r, b] of boxes) { expect(l).toBeGreaterThanOrEqual(0); expect(t).toBeGreaterThanOrEqual(0); expect(r).toBeLessThanOrEqual(viewport.width); expect(b).toBeLessThanOrEqual(viewport.height); }
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const [a, b] = [boxes[i], boxes[j]]; expect(a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]).toBe(false); }
    expect(errors).toEqual([]); await page.close();
  });
}
test('rua: joga do meio-fio, tira a última e termina a partida', async ({ browser }) => {
  test.setTimeout(150_000);
  const page = await browser.newPage({ viewport: { width: 480, height: 270 }, hasTouch: true, isMobile: true }), errors = await open(page, '&debug'), state = page.locator('#loading');
  // Só resta uma burquinha, perto da borda; a jogadeira está encostada no meio-fio do fundo.
  await page.evaluate(() => { const { match, turn } = (window as unknown as { teco: { match: any; turn: () => void } }).teco; match.phase = 'play'; match.inRing.slice(1).forEach((m: any) => { m.place = 'bag'; }); Object.assign(match.inRing[0], { x: 3.3, z: -42.9, radius: 1.5 }); match.rest[0] = { x: -20, z: -157.2 }; match.focus[0] = 3; turn(); });
  await expect(state).toHaveAttribute('data-ring', '1');
  // Com a Mão Firme não há tremor: um teco reto tem de bastar.
  await page.locator('#firm').tap(); await flick(page, 240, 160, .45);
  await expect(page.locator('#end')).toBeVisible({ timeout: 60_000 }); await expect(page.locator('#total')).toHaveText(/ganhou|Empate/); await page.locator('#again').tap(); await expect(page.locator('#pass')).toBeVisible(); await expect(state).toHaveAttribute('data-ring', '6');
  expect(errors).toEqual([]); await page.close();
});
test('rua: Mão Firme aparece cheia, liga no toque, não treme e gasta a barra', async ({ browser }) => {
  test.setTimeout(150_000);
  const page = await browser.newPage({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true }), errors = await open(page, '&debug'), state = page.locator('#loading'), button = page.locator('#firm');
  await page.evaluate(() => { const { match, turn } = (window as unknown as { teco: { match: any; turn: () => void } }).teco; match.phase = 'play'; match.focus[0] = 3; turn(); });
  await expect(button).toBeVisible(); expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44); await expect(page.locator('#hint')).toBeHidden(); await expect(page.locator('#f0 .on')).toHaveCount(3);
  await button.tap(); await expect(button).toHaveAttribute('aria-pressed', 'true'); const aim = Number(await state.getAttribute('data-angle'));
  await flick(page, 196, 511, .95); await expect(state).toHaveAttribute('data-phase', /fly|rest|result|return|pass|aim/, { timeout: 30_000 });
  const last = await page.evaluate(() => (window as unknown as { teco: { match: any } }).teco.match.log.at(-1)); expect(last.firm).toBe(true); expect(Math.abs(last.angle - aim)).toBeLessThan(.002);
  await expect(page.locator('#f0 .on')).toHaveCount(0); expect(errors).toEqual([]); await page.close();
});
