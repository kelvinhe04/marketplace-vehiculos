import { useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router'
import { useAuth } from '../auth/useAuth'
import { cx } from '../lib/cx'
import { buttonClasses } from './ui/buttonStyles'

const linkBase =
  'block rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-400'

function navLinkClass({ isActive }: { isActive: boolean }) {
  return cx(
    linkBase,
    isActive ? 'bg-white/10 text-white' : 'text-slate-300 hover:bg-white/10 hover:text-white',
  )
}

const navLinkButtonClass = cx(
  linkBase,
  'w-full text-left text-slate-300 hover:bg-white/10 hover:text-white',
)

export function Layout() {
  const { usuario, cargando, logout } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const closeMenu = () => setMenuOpen(false)

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 bg-slate-900 text-white shadow-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 px-4 py-3 sm:px-6 lg:px-8">
          <Link
            to="/"
            onClick={closeMenu}
            className="flex items-center gap-2.5 rounded-lg text-lg font-bold tracking-tight focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-400"
          >
            <span
              aria-hidden="true"
              className="flex size-9 items-center justify-center rounded-lg bg-orange-500 text-slate-900"
            >
              <svg viewBox="0 0 24 24" className="size-5" fill="currentColor">
                <path d="M5.5 11 7 7.2A2 2 0 0 1 8.9 6h6.2a2 2 0 0 1 1.9 1.2L18.5 11H20a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-1a2 2 0 0 1-4 0H9a2 2 0 0 1-4 0H4a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1h1.5zm2.4 0h8.2l-.9-2.3a.5.5 0 0 0-.5-.3H9.3a.5.5 0 0 0-.5.3L7.9 11z" />
              </svg>
            </span>
            Marketplace de Vehículos
          </Link>

          <button
            type="button"
            className="inline-flex size-11 items-center justify-center rounded-lg text-slate-200 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-400 md:hidden"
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
              'basis-full pt-2 md:block md:basis-auto md:pt-0',
              menuOpen ? 'block' : 'hidden',
            )}
          >
            <ul className="flex flex-col gap-1 pb-2 md:flex-row md:items-center md:gap-2 md:pb-0">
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
                <>
                  <li>
                    <NavLink to="/mis-anuncios" className={navLinkClass}>
                      Mis anuncios
                    </NavLink>
                  </li>
                  <li>
                    <Link
                      to="/publicar"
                      className={buttonClasses({
                        variant: 'primary',
                        className: 'w-full md:w-auto',
                      })}
                    >
                      Publicar
                    </Link>
                  </li>
                </>
              )}
              {usuario?.rol === 'admin' && (
                <li>
                  <NavLink to="/admin" className={navLinkClass}>
                    Panel admin
                  </NavLink>
                </li>
              )}
              {/* Mientras se comprueba el token guardado no se sabe si hay sesión. */}
              {!cargando &&
                (usuario ? (
                  <>
                    <li className="px-3 py-1 text-sm font-medium text-slate-200 md:max-w-[12rem] md:truncate">
                      {usuario.nombre}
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
                          className: 'w-full md:w-auto',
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

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-6 text-sm text-slate-600 sm:px-6 lg:px-8">
          Proyecto final — Tópicos Especiales II, UTP
        </div>
      </footer>
    </div>
  )
}
