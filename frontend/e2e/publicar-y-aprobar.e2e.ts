import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'
import { iniciarSesion, sufijoUnico, tarjetasDelCatalogo } from './ayudas.ts'
import { EMAIL_ADMIN, SEED_ADMIN_PASSWORD } from './entorno.ts'

const FOTO = fileURLToPath(new URL('./fixtures/foto-prueba.png', import.meta.url))

/** Busca un modelo en el catálogo y espera a que lleguen los resultados. */
async function buscarEnCatalogo(page: Page, modelo: string) {
  const respuesta = page.waitForResponse(
    (r) => r.url().includes('/api/anuncios?') && r.url().includes(`q=${modelo}`),
  )
  await page.goto(`/?q=${modelo}`)
  await respuesta
}

// E2E-2 (CA-19.2)
test('E2E-2: registrar un vendedor, publicar un anuncio y que el admin lo apruebe', async ({
  page,
}) => {
  const sufijo = sufijoUnico()
  const vendedor = {
    nombre: `Vendedor E2E ${sufijo}`,
    email: `e2e-${sufijo}@example.com`,
    password: 'clave-e2e-123',
    telefono: `+507 6${String(Date.now()).slice(-7)}`,
  }
  const modelo = `Zeta${sufijo}`

  // 1. Registro como vendedor (con teléfono).
  await page.goto('/registro')
  await page.getByLabel('Nombre').fill(vendedor.nombre)
  await page.getByLabel('Email').fill(vendedor.email)
  await page.getByLabel('Contraseña').fill(vendedor.password)
  await page.getByLabel('Vendedor').check()
  await page.getByLabel('Teléfono', { exact: true }).fill(vendedor.telefono)
  await page.getByRole('button', { name: 'Crear cuenta' }).click()
  await page.getByRole('dialog', { name: '¡Cuenta creada!' }).getByRole('button', { name: 'Continuar' }).click()
  await expect(page).toHaveURL(/\/mis-anuncios$/)

  // 2. Publicar un anuncio con 1 foto.
  await page.goto('/publicar')
  await page.getByLabel('Marca', { exact: true }).fill('Marca E2E')
  await page.getByLabel('Modelo', { exact: true }).fill(modelo)
  await page.getByLabel('Año', { exact: true }).fill('2020')
  await page.getByLabel('Color', { exact: true }).fill('Azul')
  await page.getByLabel('Tipo de carrocería').selectOption({ label: 'Sedán' })
  await page.getByLabel('Transmisión').selectOption({ label: 'Manual' })
  await page.getByLabel('Combustible').selectOption({ label: 'Gasolina' })
  await page.getByLabel('Ubicación', { exact: true }).fill('Ciudad de Panamá')
  await page.getByLabel('Precio (USD)').fill('12345')
  await page.getByLabel('Kilometraje (km)').fill('45000')
  await page.getByLabel('Condición').selectOption({ label: 'Usado' })
  await page.getByLabel('Descripción', { exact: true }).fill('Anuncio creado por la prueba E2E.')
  await page.locator('input[type="file"]').setInputFiles(FOTO)
  await expect(page.getByText('1 de 10 fotos')).toBeVisible()
  await page.getByRole('button', { name: 'Publicar anuncio' }).click()

  // 3. En "Mis anuncios" aparece como Pendiente.
  await expect(page).toHaveURL(/\/mis-anuncios$/)
  const miAnuncio = page.getByRole('listitem').filter({ hasText: modelo })
  await expect(miAnuncio).toBeVisible()
  await expect(miAnuncio.getByText('Pendiente', { exact: true })).toBeVisible()

  // 4. Todavía no está en el catálogo.
  await buscarEnCatalogo(page, modelo)
  await expect(page.getByText('No encontramos vehículos con esos filtros.')).toBeVisible()
  await expect(tarjetasDelCatalogo(page)).toHaveCount(0)

  // 5. El admin lo aprueba desde "Pendientes".
  await page.getByRole('button', { name: 'Cerrar sesión' }).click()
  await page.getByRole('dialog', { name: '¿Cerrar sesión?' }).getByRole('button', { name: 'Salir' }).click()
  await page.getByRole('dialog', { name: 'Sesión cerrada' }).getByRole('button', { name: 'Aceptar' }).click()
  await iniciarSesion(page, EMAIL_ADMIN, SEED_ADMIN_PASSWORD)
  await expect(page).toHaveURL(/\/admin$/)
  await page.getByRole('tab', { name: 'Pendientes' }).click()

  const pendiente = page.getByRole('listitem').filter({ hasText: modelo })
  // Si hay más pendientes que una página, se busca en las siguientes.
  const siguiente = page.getByRole('button', { name: 'Siguiente' })
  while (!(await pendiente.isVisible()) && (await siguiente.isEnabled().catch(() => false))) {
    await siguiente.click()
  }
  await pendiente.getByRole('button', { name: 'Aprobar' }).click()
  await page.getByRole('dialog', { name: '¿Aprobar este anuncio?' }).getByRole('button', { name: 'Sí, aprobar' }).click()
  await expect(page.getByText('Anuncio aprobado.')).toBeVisible()

  // 6. Ahora aparece en el catálogo y su detalle muestra los datos del vendedor.
  await buscarEnCatalogo(page, modelo)
  const tarjeta = tarjetasDelCatalogo(page).filter({ hasText: modelo })
  await expect(tarjeta).toHaveCount(1)
  await tarjeta.getByRole('link').first().click()

  await expect(page.getByRole('heading', { level: 1 })).toContainText(modelo)
  const contacto = page.getByRole('region', { name: 'Contactar al vendedor' })
  await expect(contacto.getByText(vendedor.nombre)).toBeVisible()
  await expect(contacto.getByText(vendedor.telefono)).toBeVisible()
  await expect(contacto.getByText(vendedor.email)).toBeVisible()
})
