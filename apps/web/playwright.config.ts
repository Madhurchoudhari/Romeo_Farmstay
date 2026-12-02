import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  use: {
    baseURL: 'http://localhost:3000',
    viewport: { width: 390, height: 844 },
    headless: true,
  },
  webServer: [
    {
      command: 'pnpm --filter @romeo/api dev',
      url: 'http://localhost:4000/api/v1/health',
      cwd: '../..',
      reuseExistingServer: true,
      timeout: 30_000,
    },
    {
      command: 'pnpm --filter @romeo/web dev',
      url: 'http://localhost:3000',
      cwd: '../..',
      reuseExistingServer: true,
      timeout: 45_000,
    },
  ],
});
