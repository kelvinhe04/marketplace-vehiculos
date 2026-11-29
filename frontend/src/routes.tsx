import type { RouteObject } from 'react-router'
import { Layout } from './components/Layout'
import { AdminPage } from './pages/AdminPage'
import { CatalogPage } from './pages/CatalogPage'
import { ComparePage } from './pages/ComparePage'
import { EditListingPage } from './pages/EditListingPage'
import { ListingDetailPage } from './pages/ListingDetailPage'
import { LoginPage } from './pages/LoginPage'
import { MyListingsPage } from './pages/MyListingsPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { PublishPage } from './pages/PublishPage'
import { RegisterPage } from './pages/RegisterPage'
import { SellerProfilePage } from './pages/SellerProfilePage'

/**
 * Rutas de la aplicación. Se definen aparte de `main.tsx` para poder probarlas
 * con `createMemoryRouter(routes, { initialEntries: [...] })`.
 */
export const routes: RouteObject[] = [
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <CatalogPage /> },
      { path: 'anuncios/:id', element: <ListingDetailPage /> },
      { path: 'anuncios/:id/editar', element: <EditListingPage /> },
      { path: 'comparar', element: <ComparePage /> },
      { path: 'login', element: <LoginPage /> },
      { path: 'registro', element: <RegisterPage /> },
      { path: 'vendedores/:id', element: <SellerProfilePage /> },
      { path: 'mis-anuncios', element: <MyListingsPage /> },
      { path: 'publicar', element: <PublishPage /> },
      { path: 'admin', element: <AdminPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]
