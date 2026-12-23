import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  globalTeardown: './e2e/ayudas.ts',
  use: { ...devices['Pixel 7'], baseURL: 'http://127.0.0.1:5173', locale: 'es-AR' },
  webServer: { command: 'npm run dev', url: 'http://127.0.0.1:5173', reuseExistingServer: true },
})
