import { expect, test } from '@playwright/test'
import { precioDeTarjeta, tarjetasDelCatalogo } from './ayudas.ts'

// E2E-1 (CA-19.1)
test('E2E-1: buscar y filtrar el catálogo', async ({ page }) => {
  await page.goto('/')
  await expect(tarjetasDelCatalogo(page).first()).toBeVisible()

  await page.getByLabel('Tipo de carrocería').selectOption({ label: 'SUV' })
  // Transmisión y precio máximo están en "Más filtros".
  await page.getByRole('button', { name: 'Más filtros' }).click()
  await page.getByLabel('Transmisión').selectOption({ label: 'Automática' })
  await page.getByLabel('Precio máximo').fill('18000')

  const respuestaFiltrada = page.waitForResponse(
    (r) => r.url().includes('/api/anuncios?') && r.url().includes('tipo_carroceria=suv'),
  )
  await page.getByRole('button', { name: 'Aplicar filtros' }).click()
  await respuestaFiltrada

  await expect(page).toHaveURL(/tipo_carroceria=suv/)
  await expect(page).toHaveURL(/transmision=automatica/)
  await expect(page).toHaveURL(/precio_max=18000/)

  const tarjetas = tarjetasDelCatalogo(page)
  await expect(async () => {
    const cantidad = await tarjetas.count()
    expect(cantidad).toBeGreaterThanOrEqual(2)
    for (let i = 0; i < cantidad; i++) {
      const tarjeta = tarjetas.nth(i)
      await expect(tarjeta).toContainText('Automática')
      expect(await precioDeTarjeta(tarjeta)).toBeLessThanOrEqual(18000)
    }
  }).toPass()

  // Orden por precio, de menor a mayor.
  const respuestaOrdenada = page.waitForResponse(
    (r) => r.url().includes('/api/anuncios?') && r.url().includes('orden=precio_asc'),
  )
  await page.getByLabel('Ordenar por').selectOption({ label: 'Precio: menor a mayor' })
  await respuestaOrdenada
  await expect(page).toHaveURL(/orden=precio_asc/)

  await expect(async () => {
    const cantidad = await tarjetas.count()
    expect(cantidad).toBeGreaterThanOrEqual(2)
    const precios: number[] = []
    for (let i = 0; i < cantidad; i++) precios.push(await precioDeTarjeta(tarjetas.nth(i)))
    expect(precios).toEqual([...precios].sort((a, b) => a - b))
  }).toPass()
})
