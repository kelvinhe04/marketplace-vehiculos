import type { ReactNode } from 'react'

/** Íconos en línea de la interfaz. Son decorativos: el texto que los acompaña da el significado. */
interface IconProps {
  className?: string
}

function Icono({ className, children }: IconProps & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  )
}

export function CarIcon({ className }: IconProps) {
  return (
    <Icono className={className}>
      <path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2" />
      <circle cx="7" cy="17" r="2" />
      <path d="M9 17h6" />
      <circle cx="17" cy="17" r="2" />
    </Icono>
  )
}

export function TrashIcon({ className }: IconProps) {
  return (
    <Icono className={className}>
      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12M9 7V4h6v3" />
    </Icono>
  )
}

export function HeartIcon({ className, lleno = false }: IconProps & { lleno?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill={lleno ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
    </svg>
  )
}

export function LogoutIcon({ className }: IconProps) {
  return (
    <Icono className={className}>
      <path d="M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3M16 8l4 4-4 4M20 12H9" />
    </Icono>
  )
}

export function ChatIcon({ className }: IconProps) {
  return (
    <Icono className={className}>
      <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.6A8 8 0 1 1 21 12z" />
    </Icono>
  )
}

export function CloseIcon({ className }: IconProps) {
  return (
    <Icono className={className}>
      <path d="M6 6l12 12M18 6 6 18" />
    </Icono>
  )
}

export function SendIcon({ className }: IconProps) {
  return (
    <Icono className={className}>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </Icono>
  )
}

export function PlusIcon({ className }: IconProps) {
  return (
    <Icono className={className}>
      <path d="M12 5v14M5 12h14" />
    </Icono>
  )
}

export function PhotoIcon({ className }: IconProps) {
  return (
    <Icono className={className}>
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <circle cx="9" cy="10" r="1.5" />
      <path d="m21 16-4.5-4.5a1.5 1.5 0 0 0-2.1 0L6 20" />
    </Icono>
  )
}

export function WrenchIcon({ className }: IconProps) {
  return (
    <Icono className={className}>
      <path d="M14.7 6.3a4 4 0 0 0-5.4 5.1L3.5 17.2a1.8 1.8 0 0 0 2.6 2.6l5.8-5.8a4 4 0 0 0 5.1-5.4l-2.4 2.4-2.4-.6-.6-2.4 2.4-2.4z" />
    </Icono>
  )
}

export function PauseIcon({ className }: IconProps) {
  return (
    <Icono className={className}>
      <path d="M9 5v14M15 5v14" />
    </Icono>
  )
}

export function CheckIcon({ className }: IconProps) {
  return (
    <Icono className={className}>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </Icono>
  )
}
