import { useLocation } from 'react-router'
import { PlaceholderPage } from '../components/PlaceholderPage'
import { Aviso } from '../components/ui/Aviso'

export function MyListingsPage() {
  // Después de publicar se llega con el aviso en el estado de navegación (CA-7.32, CA-11.12).
  const aviso = (useLocation().state as { aviso?: string } | null)?.aviso

  return (
    <>
      {aviso && (
        <Aviso tono="exito" role="status" className="mb-6">
          {aviso}
        </Aviso>
      )}
      <PlaceholderPage title="Mis anuncios" />
    </>
  )
}
