/**
 * Valores del entorno de las pruebas E2E (#19). Los comparten `playwright.config.ts` y las
 * pruebas; `preparar-bd.mjs` usa los mismos valores por defecto. Todo se puede cambiar con
 * variables de entorno.
 *
 * Los puertos y la base son distintos de los de desarrollo (8000, 5173 y la base `marketplace`)
 * para no tocar el entorno del director.
 */
export const PUERTO_API = process.env.E2E_PUERTO_API ?? '8100'
export const PUERTO_WEB = process.env.E2E_PUERTO_WEB ?? '5180'

export const URL_WEB = `http://127.0.0.1:${PUERTO_WEB}`
export const URL_API = `http://127.0.0.1:${PUERTO_API}/api`

export const DATABASE_URL =
  process.env.E2E_DATABASE_URL ??
  'postgresql+psycopg://marketplace:marketplace@localhost:5434/marketplace_e2e'

// Contraseñas de prueba (no son secretos): distintas entre sí, como exige la semilla (RN-54).
export const SEED_PASSWORD = process.env.E2E_SEED_PASSWORD ?? 'e2e-semilla-1'
export const SEED_ADMIN_PASSWORD = process.env.E2E_SEED_ADMIN_PASSWORD ?? 'e2e-admin-1'

export const EMAIL_ADMIN = 'admin@example.com'
