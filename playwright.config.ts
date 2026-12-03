import 'dotenv/config';
import { defineConfig, devices } from '@playwright/test';

// Browser failure snapshots can include form inputs and capability links.
process.env.PLAYWRIGHT_NO_COPY_PROMPT = '1';

const port = Number(process.env.E2E_PORT ?? 3100);
const baseURL = process.env.BASE_URL ?? `http://localhost:${port}`;
const smoke = process.env.DROPDESK_SMOKE === '1';
const commonViewport = { width: 1440, height: 900 };
const browsers = [
  { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: commonViewport } },
  { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: commonViewport, deviceScaleFactor: 1 } },
  ...(process.env.CI ? [{ name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: commonViewport } }] : []),
];

export default defineConfig({
  testDir: './e2e',
  testMatch: smoke ? '**/smoke.spec.ts' : '**/dropdesk.spec.ts',
  timeout: process.platform === "win32" ? 240_000 : 120_000,
  expect: { timeout: process.platform === "win32" ? 60_000 : 18_000 },
  workers: 2,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['junit', { outputFile: 'test-results/junit.xml' }]],
  use: { baseURL, trace: 'off', screenshot: 'off', video: 'off', acceptDownloads: true },
  projects: smoke ? browsers.slice(0, 1) : browsers,
  webServer: process.env.BASE_URL ? undefined : {
    command: (process.env.E2E_PREBUILT === '1' ? '' : 'npm run build && ') +
      `npm run start -- --hostname localhost --port ${port}`,
    url: `${baseURL}/api/health`,
    env: { APP_URL: baseURL, NODE_OPTIONS: process.env.NODE_OPTIONS ?? (process.platform === 'win32' ? '--use-system-ca' : '') },
    reuseExistingServer: false,
    timeout: 360_000,
  },
});