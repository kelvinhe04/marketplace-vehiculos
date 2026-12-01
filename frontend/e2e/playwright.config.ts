import { defineConfig, devices } from '@playwright/test'
import {
  DATABASE_URL,
  PUERTO_API,
  PUERTO_WEB,
  SEED_ADMIN_PASSWORD,
  SEED_PASSWORD,
  URL_API,
  URL_WEB,
} from './entorno.ts'

const enCI = Boolean(process.env.CI)

// La base se prepara antes con `preparar-bd.mjs`; `npm run e2e` hace los dos pasos.
export default defineConfig({
  testDir: '.',
  testMatch: '**/*.e2e.ts',
  outputDir: '../test-results',
  // Los flujos comparten la base y el límite de peticiones del chat: se corren de uno en uno.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: enCI,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: enCI
    ? [['list'], ['html', { outputFolder: '../playwright-report', open: 'never' }]]
    : [['list']],
  use: {
    baseURL: URL_WEB,
    locale: 'es-PA',
    // Captura y trace solo si el flujo falla (CA-19.6).
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      // Backend con el proveedor de LLM falso y las fotos en disco (sin Cloudinary).
      command: `uv run uvicorn app.main:app --host 127.0.0.1 --port ${PUERTO_API}`,
      cwd: '../../backend',
      url: `${URL_API}/health`,
      reuseExistingServer: !enCI,
      timeout: 120_000,
      env: {
        DATABASE_URL,
        LLM_PROVIDER: 'fake',
        CLOUDINARY_URL: '',
        FRONTEND_URL: URL_WEB,
        JWT_SECRET: process.env.JWT_SECRET || 'secreto-solo-para-pruebas-e2e-0123456789',
        SEED_PASSWORD,
        SEED_ADMIN_PASSWORD,
      },
    },
    {
      command: `npx vite --host 127.0.0.1 --port ${PUERTO_WEB} --strictPort`,
      cwd: '..',
      url: URL_WEB,
      reuseExistingServer: !enCI,
      timeout: 120_000,
      env: { VITE_API_URL: URL_API },
    },
  ],
})
