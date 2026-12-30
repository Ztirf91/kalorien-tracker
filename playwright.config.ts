import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  use: { ...devices['Pixel 7'], baseURL: 'http://localhost:4173', locale: 'de-DE', timezoneId: 'Europe/Berlin', trace: 'retain-on-failure', launchOptions: { executablePath: process.env.PW_CHROMIUM || undefined } },
  webServer: [
    { command: 'node tests/mock-openai.mjs', url: 'http://127.0.0.1:4999/', env: { MOCK_DELAY: '250' } },
    { command: 'npm run build && npx vite preview --port 4173', url: 'http://localhost:4173', timeout: 120_000, reuseExistingServer: !!process.env.FERTIGES_PAKET, env: { OPENAI_API_KEY: 'sk-test', APP_ZUGANGSCODE: 'testcode-1', OPENAI_BASE_URL: 'http://127.0.0.1:4999/v1' } },
  ],
});
