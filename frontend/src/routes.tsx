import { Outlet, type RouteObject } from 'react-router'
import { AuthProvider } from './auth/AuthProvider'
import { ProtectedRoute } from './auth/ProtectedRoute'
import { Layout } from './components/Layout'
import { FavoritosProvider } from './lib/FavoritosProvider'
import { AdminPage } from './pages/AdminPage'
import { CatalogPage } from './pages/CatalogPage'
import { ComparePage } from './pages/ComparePage'
import { EditListingPage } from './pages/EditListingPage'
import { FavoritesPage } from './pages/FavoritesPage'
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
 *
 * La sesión (`AuthProvider`) vive en la ruta raíz, dentro del router, porque
 * navega a `/login` cuando el token expira.
 */
export const routes: RouteObject[] = [
  {
    element: (
      <AuthProvider>
        <FavoritosProvider>
          <Outlet />
        </FavoritosProvider>
      </AuthProvider>
    ),
    children: [
      {
        path: '/',
        element: <Layout />,
        children: [
          { index: true, element: <CatalogPage /> },
          { path: 'anuncios/:id', element: <ListingDetailPage /> },
          {
            path: 'anuncios/:id/editar',
            element: (
              <ProtectedRoute rol="vendedor">
                <EditListingPage />
              </ProtectedRoute>
            ),
          },
          { path: 'comparar', element: <ComparePage /> },
          { path: 'login', element: <LoginPage /> },
          { path: 'registro', element: <RegisterPage /> },
          { path: 'vendedores/:id', element: <SellerProfilePage /> },
          {
            path: 'favoritos',
            element: (
              <ProtectedRoute rol="comprador">
                <FavoritesPage />
              </ProtectedRoute>
            ),
          },
          {
            path: 'mis-anuncios',
            element: (
              <ProtectedRoute rol="vendedor">
                <MyListingsPage />
              </ProtectedRoute>
            ),
          },
          {
            path: 'publicar',
            element: (
              <ProtectedRoute rol="vendedor">
                <PublishPage />
              </ProtectedRoute>
            ),
          },
          {
            path: 'admin',
            element: (
              <ProtectedRoute rol="admin">
                <AdminPage />
              </ProtectedRoute>
            ),
          },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
]
