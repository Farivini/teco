import { test, expect } from '@playwright/test';
for (const viewport of [{width: 393, height: 852}, {width: 852, height: 393}]) {
  test(`ambiente pronto em ${viewport.width}x${viewport.height}`, async ({page}) => {
    await page.setViewportSize(viewport);
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('/');
    await expect(page.locator('#status')).toHaveAttribute('data-result', 'ok', {timeout: 20_000});
    await expect(page.locator('#graphics')).toHaveText('OK');
    await expect(page.locator('#physics')).toHaveText('OK');
    expect(errors).toEqual([]);
  });
}
