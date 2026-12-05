import { useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router'
import { useAuth } from '../auth/useAuth'
import { cx } from '../lib/cx'
import { BarraComparar } from './anuncios/BarraComparar'
import { ChatWidget } from './chat/ChatWidget'
import { Button } from './ui/Button'
import { buttonClasses } from './ui/buttonStyles'
import { TransicionPagina } from './ui/TransicionPagina'
import { CarIcon, CheckIcon, LogoutIcon, PlusIcon } from './ui/icons'
import { Modal } from './ui/Modal'

const linkBase =
  'block rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-senal-400'

function navLinkClass({ isActive }: { isActive: boolean }) {
  return cx(
    linkBase,
    isActive
      ? 'bg-white/10 text-senal-300'
      : 'text-asfalto-200 hover:bg-white/10 hover:text-white',
  )
}

const navLinkButtonClass = cx(
  linkBase,
  'w-full text-left text-asfalto-200 hover:bg-white/10 hover:text-white',
)

const footerLinkClass =
  'rounded text-sm text-asfalto-300 hover:text-senal-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-senal-400'

/** Logo: el nombre del sitio sobre una placa, con el código del país en la franja oscura. */
function Marca({ className }: { className?: string }) {
  return (
    <span
      className={cx(
        'inline-flex items-stretch overflow-hidden rounded-md border-2 border-asfalto-900 bg-senal-400 text-asfalto-900 shadow-[0_0_0_1px_rgb(255_255_255/0.25)]',
        className,
      )}
    >
      <span className="flex items-center gap-1.5 px-2.5 py-0.5 font-display text-xl font-bold tracking-normal">
        <CarIcon className="size-4" />
        AutoMercado
      </span>
      <span className="flex items-center bg-asfalto-900 px-1.5 font-display text-sm font-bold tracking-wider text-senal-400">
        PA
      </span>
    </span>
  )
}

export function Layout() {
  const { usuario, cargando, logout } = useAuth()
  const [confirmandoSalida, setConfirmandoSalida] = useState(false)
  const [sesionCerrada, setSesionCerrada] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const closeMenu = () => setMenuOpen(false)

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 bg-asfalto-900 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 px-4 py-3 sm:px-6 lg:px-8">
          <Link
            to="/"
            aria-label="AutoMercado PA, ir al inicio"
            onClick={closeMenu}
            className="rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-senal-400"
          >
            <Marca />
          </Link>

          <button
            type="button"
            className="inline-flex size-11 items-center justify-center rounded-lg text-asfalto-100 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-senal-400 md:hidden"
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
              'basis-full border-t border-white/10 pt-2 md:block md:flex-1 md:basis-auto md:border-0 md:pt-0',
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
              {usuario?.rol === 'comprador' && (
                <li>
                  <NavLink to="/favoritos" className={navLinkClass}>
                    Favoritos
                  </NavLink>
                </li>
              )}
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
                        className="flex size-8 shrink-0 items-center justify-center rounded-full bg-senal-400 text-sm font-bold text-asfalto-900"
                      >
                        {usuario.nombre.trim().charAt(0).toUpperCase()}
                      </span>
                      <span className="truncate text-sm font-semibold text-white">
                        {usuario.nombre}
                      </span>
                    </li>
                    <li>
                      <button
                        type="button"
                        onClick={() => setConfirmandoSalida(true)}
                        className={navLinkButtonClass}
                      >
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

      <TransicionPagina />

      {confirmandoSalida && (
        <Modal
          titulo="¿Cerrar sesión?"
          descripcion="Tendrás que iniciar sesión de nuevo para publicar anuncios o guardar favoritos."
          icono={<LogoutIcon className="size-7" />}
          onCerrar={() => setConfirmandoSalida(false)}
        >
          <Button variant="secondary" onClick={() => setConfirmandoSalida(false)}>
            Cancelar
          </Button>
          <Button
            data-autofocus
            onClick={() => {
              setConfirmandoSalida(false)
              logout()
              setSesionCerrada(true)
            }}
          >
            Salir
          </Button>
        </Modal>
      )}

      {sesionCerrada && (
        <Modal
          tono="exito"
          titulo="Sesión cerrada"
          descripcion="Cerraste sesión correctamente. ¡Hasta pronto!"
          icono={<CheckIcon className="size-7" />}
          onCerrar={() => setSesionCerrada(false)}
        >
          <Button data-autofocus className="w-full sm:w-auto" onClick={() => setSesionCerrada(false)}>
            Aceptar
          </Button>
        </Modal>
      )}

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <Outlet />
      </main>

      <footer className="mt-8 bg-asfalto-900 text-asfalto-300">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-3 lg:px-8">
          <div>
            <Marca />
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-asfalto-300">
              Compra y vende vehículos nuevos y usados en Panamá. Cada anuncio lo revisa un
              administrador antes de publicarse.
            </p>
          </div>
          <nav aria-label="Pie de página">
            <h2 className="font-display text-lg font-bold tracking-wide text-white">Explorar</h2>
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
            <h2 className="font-display text-lg font-bold tracking-wide text-white">Para vendedores</h2>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-asfalto-300">
              Publica tu vehículo con hasta 10 fotos y gestiona tus anuncios desde un solo lugar.
            </p>
          </div>
        </div>
        <div className="border-t border-white/10">
          <p className="mx-auto max-w-6xl px-4 py-4 text-xs text-asfalto-400 sm:px-6 lg:px-8">
            © {new Date().getFullYear()} AutoMercado PA · Proyecto final — Tópicos Especiales II,
            UTP
          </p>
        </div>
      </footer>
      <BarraComparar />
      <ChatWidget />
    </div>
  )
}
