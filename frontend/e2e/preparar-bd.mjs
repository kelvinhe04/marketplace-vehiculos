// Prepara la base de las pruebas E2E (#19): la crea si falta, aplica las migraciones, carga los
// datos semilla y reindexa los embeddings, todo con el proveedor de LLM `fake`.
// Se puede repetir sobre la misma base: la semilla y la reindexación son idempotentes.
//
// Uso (desde frontend/): `npm run e2e:preparar`. `npm run e2e` ya lo llama.
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const BACKEND = fileURLToPath(new URL('../../backend', import.meta.url))

const databaseUrl =
  process.env.E2E_DATABASE_URL ??
  'postgresql+psycopg://marketplace:marketplace@localhost:5434/marketplace_e2e'

// Nunca se prepara una base que no sea de E2E: así no se toca la de desarrollo ni la de pytest.
const nombreBase = new URL(databaseUrl.replace('+psycopg', '')).pathname.slice(1)
if (!/^[a-z0-9_]+_e2e$/.test(nombreBase)) {
  console.error(
    `La base "${nombreBase}" no termina en "_e2e"; por seguridad no se prepara. ` +
      'Usa una base aparte, por ejemplo marketplace_e2e (variable E2E_DATABASE_URL).',
  )
  process.exit(1)
}

const env = {
  ...process.env,
  DATABASE_URL: databaseUrl,
  LLM_PROVIDER: 'fake',
  CLOUDINARY_URL: '',
  JWT_SECRET: process.env.JWT_SECRET || 'secreto-solo-para-pruebas-e2e-0123456789',
  SEED_PASSWORD: process.env.E2E_SEED_PASSWORD ?? 'e2e-semilla-1',
  SEED_ADMIN_PASSWORD: process.env.E2E_SEED_ADMIN_PASSWORD ?? 'e2e-admin-1',
}

function uv(titulo, ...args) {
  console.log(`\n> ${titulo}`)
  const resultado = spawnSync('uv', ['run', ...args], { cwd: BACKEND, env, stdio: 'inherit' })
  if (resultado.status !== 0) {
    console.error(`Falló: ${titulo}`)
    process.exit(resultado.status ?? 1)
  }
}

const crearBase = `
import os
from sqlalchemy import create_engine, make_url, text
url = make_url(os.environ["DATABASE_URL"])
motor = create_engine(url.set(database="postgres"), isolation_level="AUTOCOMMIT")
with motor.connect() as c:
    existe = c.scalar(text("SELECT 1 FROM pg_database WHERE datname = :n"), {"n": url.database})
    if not existe:
        c.execute(text('CREATE DATABASE "' + url.database + '"'))
        print("Base creada:", url.database)
    else:
        print("La base ya existe:", url.database)
`

uv('Crear la base de pruebas si no existe', 'python', '-c', crearBase)
uv('Migraciones', 'alembic', 'upgrade', 'head')
uv('Datos semilla', 'python', '-m', 'app.scripts.seed')
uv('Reindexación de embeddings', 'python', '-m', 'app.scripts.reindexar')
