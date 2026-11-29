import { useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router'
import { useAuth } from '../auth/useAuth'
import { cx } from '../lib/cx'
import { buttonClasses } from './ui/buttonStyles'
import { CarIcon, PlusIcon } from './ui/icons'

const linkBase =
  'block rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700'

function navLinkClass({ isActive }: { isActive: boolean }) {
  return cx(
    linkBase,
    isActive
      ? 'bg-blue-50 text-blue-700'
      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
  )
}

const navLinkButtonClass = cx(
  linkBase,
  'w-full text-left text-slate-600 hover:bg-slate-100 hover:text-slate-900',
)

const footerLinkClass =
  'rounded text-sm text-slate-600 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700'

/** Logo: ícono de auto sobre azul y el nombre del sitio. */
function Marca({ className }: { className?: string }) {
  return (
    <span
      className={cx('flex items-center gap-2.5 text-lg font-extrabold tracking-tight', className)}
    >
      <span
        aria-hidden="true"
        className="flex size-9 items-center justify-center rounded-xl bg-blue-700 text-white shadow-sm"
      >
        <CarIcon className="size-5" />
      </span>
      <span>
        AutoMercado <span className="text-blue-700">PA</span>
      </span>
    </span>
  )
}

export function Layout() {
  const { usuario, cargando, logout } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const closeMenu = () => setMenuOpen(false)

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 px-4 py-3 sm:px-6 lg:px-8">
          <Link
            to="/"
            onClick={closeMenu}
            className="rounded-lg text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            <Marca />
          </Link>

          <button
            type="button"
            className="inline-flex size-11 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 md:hidden"
            aria-expanded={menuOpen}
            aria-controls="menu-principal"
            aria-label={menuOpen ? 'Cerrar menú' : 'Abrir menú'}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <svg
              viewBox="0 0 24 24"
              className="size-6"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              {menuOpen ? (
                <path d="M6 6l12 12M18 6 6 18" />
              ) : (
                <path d="M4 7h16M4 12h16M4 17h16" />
              )}
            </svg>
          </button>

          <nav
            id="menu-principal"
            aria-label="Principal"
            onClick={closeMenu}
            className={cx(
              'basis-full border-t border-slate-100 pt-2 md:block md:flex-1 md:basis-auto md:border-0 md:pt-0',
              menuOpen ? 'block' : 'hidden',
            )}
          >
            <ul className="flex flex-col gap-1 pb-2 md:flex-row md:items-center md:gap-1 md:pb-0">
              <li>
                <NavLink to="/" end className={navLinkClass}>
                  Catálogo
                </NavLink>
              </li>
              <li>
                <NavLink to="/comparar" className={navLinkClass}>
                  Comparar
                </NavLink>
              </li>
              {usuario?.rol === 'vendedor' && (
                <li>
                  <NavLink to="/mis-anuncios" className={navLinkClass}>
                    Mis anuncios
                  </NavLink>
                </li>
              )}
              {usuario?.rol === 'admin' && (
                <li>
                  <NavLink to="/admin" className={navLinkClass}>
                    Panel admin
                  </NavLink>
                </li>
              )}

              {/* Empuja lo que sigue (acciones y sesión) al borde derecho en escritorio. */}
              <li aria-hidden="true" className="hidden md:block md:flex-1" />

              {usuario?.rol === 'vendedor' && (
                <li>
                  <Link
                    to="/publicar"
                    className={buttonClasses({
                      variant: 'primary',
                      className: 'my-1 w-full md:my-0 md:w-auto',
                    })}
                  >
                    <PlusIcon className="size-4" />
                    Publicar
                  </Link>
                </li>
              )}
              {/* Mientras se comprueba el token guardado no se sabe si hay sesión. */}
              {!cargando &&
                (usuario ? (
                  <>
                    <li className="flex items-center gap-2 px-3 py-1 md:max-w-56 md:pl-4">
                      <span
                        aria-hidden="true"
                        className="flex size-8 shrink-0 items-center justify-center rounded-full bg-blue-100 text-sm font-bold text-blue-700"
                      >
                        {usuario.nombre.trim().charAt(0).toUpperCase()}
                      </span>
                      <span className="truncate text-sm font-medium text-slate-800">
                        {usuario.nombre}
                      </span>
                    </li>
                    <li>
                      <button type="button" onClick={logout} className={navLinkButtonClass}>
                        Cerrar sesión
                      </button>
                    </li>
                  </>
                ) : (
                  <>
                    <li>
                      <NavLink to="/login" className={navLinkClass}>
                        Iniciar sesión
                      </NavLink>
                    </li>
                    <li>
                      <Link
                        to="/registro"
                        className={buttonClasses({
                          variant: 'primary',
                          className: 'my-1 w-full md:my-0 md:w-auto',
                        })}
                      >
                        Registrarse
                      </Link>
                    </li>
                  </>
                ))}
            </ul>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <Outlet />
      </main>

      <footer className="mt-8 border-t border-slate-200 bg-white">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-3 lg:px-8">
          <div>
            <Marca className="text-base" />
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-slate-600">
              Compra y vende vehículos nuevos y usados en Panamá. Cada anuncio lo revisa un
              administrador antes de publicarse.
            </p>
          </div>
          <nav aria-label="Pie de página">
            <h2 className="text-sm font-semibold text-slate-900">Explorar</h2>
            <ul className="mt-3 space-y-2">
              <li>
                <Link to="/" className={footerLinkClass}>
                  Ver catálogo
                </Link>
              </li>
              <li>
                <Link to="/comparar" className={footerLinkClass}>
                  Comparar vehículos
                </Link>
              </li>
            </ul>
          </nav>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Para vendedores</h2>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-slate-600">
              Publica tu vehículo con hasta 10 fotos y gestiona tus anuncios desde un solo lugar.
            </p>
          </div>
        </div>
        <div className="border-t border-slate-100">
          <p className="mx-auto max-w-6xl px-4 py-4 text-xs text-slate-500 sm:px-6 lg:px-8">
            © {new Date().getFullYear()} AutoMercado PA · Proyecto final — Tópicos Especiales II,
            UTP
          </p>
        </div>
      </footer>
    </div>
  )
}
