import { defineConfig, devices } from '@playwright/test';

const PORT = 4174;
const gpuArgs = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];

/**
 * Browser tests run against the production build served from a
 * sub-directory (like GitHub Pages). Run `npm run build` first.
 */
export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: 2,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}/alpine-empire/`,
    trace: 'off',
    launchOptions: { args: gpuArgs },
  },
  webServer: {
    command: `node scripts/serve-dist.mjs`,
    url: `http://localhost:${PORT}/alpine-empire/`,
    reuseExistingServer: true,
    env: { PORT: String(PORT) },
  },
  projects: [
    { name: 'desktop', use: { browserName: 'chromium', viewport: { width: 1366, height: 820 } } },
    { name: 'iphone', use: { ...devices['iPhone 13'], browserName: 'chromium' } },
    { name: 'ipad', use: { ...devices['iPad (gen 7)'], browserName: 'chromium' } },
  ],
});
