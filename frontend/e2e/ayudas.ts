import { expect, type Locator, type Page } from '@playwright/test'

/** Sufijo distinto en cada corrida (fecha y hora en base 36), para repetir las pruebas sobre la misma base. */
export function sufijoUnico(): string {
  return Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36)
}

/** Número de un texto con formato: `$18,000` → 18000, `72,000 km` → 72000. */
export function aNumero(texto: string): number {
  const coincidencia = /\d[\d,]*/.exec(texto)
  if (!coincidencia) throw new Error(`No hay un número en "${texto}"`)
  return Number(coincidencia[0].replaceAll(',', ''))
}

/** Tarjetas de vehículos del catálogo (`/`). */
export function tarjetasDelCatalogo(page: Page): Locator {
  return page
    .getByRole('region', { name: 'Resultados' })
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading', { level: 3 }) })
}

/** Precio que muestra una tarjeta del catálogo. */
export async function precioDeTarjeta(tarjeta: Locator): Promise<number> {
  return aNumero(await tarjeta.locator('p.font-display').innerText())
}

/** Valor de una fila de la ficha técnica del detalle de un anuncio. */
export async function valorDeFicha(page: Page, nombre: string): Promise<string> {
  const fila = page.locator('dl > div').filter({ has: page.getByText(nombre, { exact: true }) })
  return fila.locator('dd').innerText()
}

export async function iniciarSesion(page: Page, email: string, password: string): Promise<void> {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Contraseña').fill(password)
  await page.getByRole('button', { name: 'Iniciar sesión' }).click()
}

/** Abre el chat flotante y envía un mensaje; devuelve el panel del asistente. */
export async function enviarAlAsistente(page: Page, mensaje: string): Promise<Locator> {
  await page.getByRole('button', { name: 'Abrir asistente' }).click()
  const panel = page.getByRole('dialog', { name: 'Asistente del marketplace' })
  await expect(panel).toBeVisible()
  await panel.getByPlaceholder('Escribe tu pregunta').fill(mensaje)
  await panel.getByRole('button', { name: 'Enviar' }).click()
  return panel
}
