import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/browser',
  timeout: 65_000,
  expect: { timeout: 18_000 },
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:4173/abdullaah-turn-based-game/',
    viewport: { width: 1024, height: 640 },
    launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort --bypass-lock --base /abdullaah-turn-based-game/',
    url: 'http://127.0.0.1:4173/abdullaah-turn-based-game/',
    reuseExistingServer: !process.env.CI,
  },
});
