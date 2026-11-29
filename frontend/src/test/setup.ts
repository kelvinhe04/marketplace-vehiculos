import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

// jsdom no implementa `scrollTo`; el catálogo lo usa al cambiar de página.
window.scrollTo = vi.fn()

afterEach(() => {
  cleanup()
})
