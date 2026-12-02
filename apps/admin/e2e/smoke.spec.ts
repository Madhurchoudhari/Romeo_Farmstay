import { expect, test } from '@playwright/test';

test.describe('Romeo Farmstay Admin Smoke Tests', () => {
  test('Farmhouse Admin: login, open bookings, open booking detail', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/email address/i).fill('admin.valley@romeofarmstay.local');
    await page.getByLabel(/password/i).fill('FarmAdmin@123');
    await page.getByRole('button', { name: /sign in/i }).click();

    await expect(page).toHaveURL(/\/admin\/bookings/);
    await expect(page.getByRole('heading', { name: 'Bookings' })).toBeVisible();

    await page.getByRole('link', { name: 'RF-SEED-0001' }).click();
    await expect(page.getByRole('heading', { name: /Booking RF-SEED-0001/i })).toBeVisible();
  });

  test('Super Admin: login and open farmhouses list', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/email address/i).fill('superadmin@romeofarmstay.local');
    await page.getByLabel(/password/i).fill('SuperAdmin@123');
    await page.getByRole('button', { name: /sign in/i }).click();

    await expect(page).toHaveURL(/\/superadmin\/farmhouses/);
    await expect(page.getByRole('heading', { name: 'Platform Farmhouses' })).toBeVisible();
    await expect(page.getByText('Romeo Valley Retreat')).toBeVisible();
  });
});
