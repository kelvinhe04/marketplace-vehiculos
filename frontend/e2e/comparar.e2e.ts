import { expect, test } from '@playwright/test'
import { precioDeTarjeta, tarjetasDelCatalogo } from './ayudas.ts'

// E2E-3 (CA-19.3)
test('E2E-3: comparar 2 vehículos', async ({ page }) => {
  await page.goto('/')
  const tarjetas = tarjetasDelCatalogo(page)
  await expect(tarjetas.nth(1)).toBeVisible()

  const elegidas: Array<{ titulo: string; precio: number }> = []
  for (const indice of [0, 1]) {
    const tarjeta = tarjetas.nth(indice)
    elegidas.push({
      titulo: (await tarjeta.getByRole('heading', { level: 3 }).innerText()).trim(),
      precio: await precioDeTarjeta(tarjeta),
    })
    await tarjeta.getByRole('button', { name: 'Comparar', exact: true }).click()
  }

  await page.getByRole('button', { name: 'Comparar (2)' }).click()
  await expect(page).toHaveURL(/\/comparar\?ids=\d+(%2C|,)\d+/)

  const tabla = page.getByRole('table', { name: 'Comparación de vehículos' })
  await expect(tabla.getByRole('columnheader')).toHaveCount(2)
  const filaPrecio = tabla.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'Precio' }) })

  for (const [i, { titulo, precio }] of elegidas.entries()) {
    await expect(tabla.getByRole('columnheader').nth(i)).toContainText(titulo)
    await expect(filaPrecio.getByRole('cell').nth(i)).toHaveText(`$${precio.toLocaleString('en-US')}`)
  }
})
