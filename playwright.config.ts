import { defineConfig, devices } from '@playwright/test'

const phone = {
  ...devices['Pixel 7'], viewport: { width: 375, height: 760 }, permissions: ['microphone'],
  launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
}

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: 4,
  timeout: 30_000,
  // Most tests run with animations off, as a phone can ask for. The tests about animations turn them on.
  use: { baseURL: 'http://localhost:4173', trace: 'retain-on-failure', contextOptions: { reducedMotion: 'reduce' } },
  webServer: { command: 'npx vite build && npx vite preview --port 4173 --strictPort', url: 'http://localhost:4173', reuseExistingServer: false, env: { FAKE_AI: '1' } },
  projects: [
    { name: 'phone', grepInvert: /@shared/, use: phone },
    // A shared key reaches every account on the test server, so this one waits until the others are done.
    { name: 'shared', grep: /@shared/, dependencies: ['phone'], use: phone },
  ],
})
