import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  use: {
    baseURL: 'http://localhost:5188',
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
      command: 'pnpm --filter @romeo/admin exec vite --port 5188',
      url: 'http://localhost:5188',
      cwd: '../..',
      reuseExistingServer: false,
      timeout: 30_000,
    },
  ],
});
