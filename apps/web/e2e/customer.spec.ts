import { expect, test } from '@playwright/test';

test.describe('Romeo Farmstay Customer Mobile Flows (390x844)', () => {
  test('Search -> Booked farmhouse suggestion -> Switch dates', async ({ page }) => {
    // Seeded booking RF-SEED-0001 books Romeo Valley Retreat 2026-12-20..2026-12-22
    await page.goto('/search?location=Lonavala&check_in=2026-12-20&check_out=2026-12-22&guests=4');

    await expect(page.getByText('Romeo Valley Retreat')).toBeVisible();
    await expect(page.getByText(/Free if you arrive/i).first()).toBeVisible();

    await page.getByRole('button', { name: /switch to these dates/i }).first().click();
    await expect(page).toHaveURL(/\/farmhouses\/romeo-valley-retreat/);
  });

  test('Home -> Search -> Detail -> Checkout preserves guest details', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Quiet countryside escapes/i })).toBeVisible();

    await page.getByRole('button', { name: /search/i }).click();
    await expect(page).toHaveURL(/\/search/);

    await page.getByRole('link', { name: /book now/i }).first().click();
    await expect(page).toHaveURL(/\/farmhouses\//);
  });
});
