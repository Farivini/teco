import { test, expect } from '@playwright/test';

for (const viewport of [{ width: 393, height: 852 }, { width: 852, height: 393 }]) {
  test(`rua: carrega, mira, dispara e volta a mirar em ${viewport.width}x${viewport.height}`, async ({ browser }) => {
    test.setTimeout(150_000);
    const page = await browser.newPage({ viewport, hasTouch: true, isMobile: true }), errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto('/rua.html');
    const state = page.locator('#loading'), data = () => state.evaluate(e => ({ ...(e as HTMLElement).dataset }));
    await expect(state).toHaveAttribute('data-result', 'ok', { timeout: 45_000 });
    await expect(state).toHaveAttribute('data-phase', 'aim');
    const first = await data(), touch = await page.context().newCDPSession(page), x = viewport.width / 2, y = viewport.height * .6;
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: { x: number; y: number }[]) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: points });
    // Arrastar muda a mira; segurar carrega.
    await send('touchStart', [{ x, y }]); await expect(state).toHaveAttribute('data-phase', 'charge', { timeout: 25_000 });
    await send('touchMove', [{ x: x + 60, y }]);
    await expect.poll(async () => Number((await data()).angle), { timeout: 25_000 }).toBeGreaterThan(Number(first.angle) + .03);
    await send('touchMove', [{ x, y }]);
    await expect.poll(async () => Number((await data()).power), { timeout: 25_000 }).toBeGreaterThan(.5);
    await send('touchEnd', []);
    await expect(state).toHaveAttribute('data-shots', '1', { timeout: 25_000 });
    await expect(page.locator('#pips i.used')).toHaveCount(1);
    await expect(state).toHaveAttribute('data-phase', 'aim', { timeout: 60_000 });
    await expect(page.locator('#count')).toHaveText('2/5');
    await page.locator('#reset').tap();
    await expect(page.locator('#count')).toHaveText('1/5', { timeout: 20_000 }); await expect(page.locator('#score')).toHaveText('0');
    // Nenhum elemento do HUD sai da tela ou se sobrepõe.
    const boxes = await page.locator('#turn, #points, #force, nav').evaluateAll(list => list.map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }));
    for (const [l, t, r, b] of boxes) { expect(l).toBeGreaterThanOrEqual(0); expect(t).toBeGreaterThanOrEqual(0); expect(r).toBeLessThanOrEqual(viewport.width); expect(b).toBeLessThanOrEqual(viewport.height); }
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const [a, b] = [boxes[i], boxes[j]]; expect(a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]).toBe(false); }
    expect(errors).toEqual([]); await page.close();
  });
}
