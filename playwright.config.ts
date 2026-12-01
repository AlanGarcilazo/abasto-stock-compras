import { defineConfig, devices } from '@playwright/test'
export default defineConfig({
  testDir: './tests/ui',
  use: {
    baseURL: process.env.ABASTO_TEST_URL || 'http://127.0.0.1:5294',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 940 } } },
    { name: 'mobile', use: { ...devices['Pixel 7'], defaultBrowserType: 'chromium' } },
  ],
})
