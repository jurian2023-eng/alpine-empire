import { defineConfig, devices } from '@playwright/test';

const PORT = 4174;
/** LIVE_URL=https://…/alpine-empire/ runs the suite against a published build instead of dist/. */
const LIVE_URL = process.env.LIVE_URL;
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
  // GitHub runners render WebGL in software (SwiftShader) and are noticeably
  // less responsive: one worker, retries, and a trace of every retried test.
  workers: process.env.CI ? 1 : 2,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: LIVE_URL ?? `http://localhost:${PORT}/alpine-empire/`,
    trace: process.env.CI ? 'retain-on-first-failure' : 'off',
    launchOptions: process.env.PW_EXTRA ? {} : { args: gpuArgs },
  },
  webServer: LIVE_URL
    ? undefined
    : {
        command: `node scripts/serve-dist.mjs`,
        url: `http://localhost:${PORT}/alpine-empire/`,
        reuseExistingServer: true,
        env: { PORT: String(PORT) },
      },
  projects: process.env.PW_EXTRA
    ? [
        // Optional engines (installed separately, see docs/TEST_REPORT.md):
        // PW_EXTRA=1 PLAYWRIGHT_BROWSERS_PATH=<dir> npx playwright test
        // WebKit here is Playwright's Linux WebKit build – not Safari on iOS.
        { name: 'webkit-iphone', use: { ...devices['iPhone 13'] } },
        { name: 'webkit-ipad', use: { ...devices['iPad (gen 7)'] } },
        {
          name: 'firefox',
          // Live runs in the cloud container: Playwright's Firefox does not trust the
          // container's TLS-inspecting proxy (own certificate store) – not a site issue.
          use: { browserName: 'firefox', viewport: { width: 1366, height: 820 }, ignoreHTTPSErrors: !!LIVE_URL },
        },
      ]
    : [
        { name: 'desktop', use: { browserName: 'chromium', viewport: { width: 1366, height: 820 } } },
        { name: 'iphone', use: { ...devices['iPhone 13'], browserName: 'chromium' } },
        { name: 'ipad', use: { ...devices['iPad (gen 7)'], browserName: 'chromium' } },
      ],
});
