import { defineConfig } from '@playwright/test';

// End-to-end tests run the real app against the Firebase emulators (no keys needed).
// Run with: npm run test:e2e   (needs Java 11+ for the emulators)
export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:5173',
    trace: 'retain-on-failure',
    // Use a locally installed Chrome when the Playwright browser download is not available.
    launchOptions: process.env.PW_CHROME_PATH ? { executablePath: process.env.PW_CHROME_PATH } : {},
  },
  webServer: {
    command: 'npx vite --host 127.0.0.1 --port 5173 --strictPort',
    url: 'http://127.0.0.1:5173',
    reuseExistingServer: false,
    env: { VITE_USE_EMULATORS: 'true' },
  },
});
