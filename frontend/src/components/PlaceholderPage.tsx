import { EmptyState } from './ui/EmptyState'
import { WrenchIcon } from './ui/icons'

/** Marcador de una pantalla que todavía no se construye. Se reemplaza al implementar su issue. */
export function PlaceholderPage({ title }: { title: string }) {
  return (
    <section>
      <h1 className="text-4xl font-bold tracking-normal text-asfalto-900">{title}</h1>
      <EmptyState
        className="mt-6"
        icon={<WrenchIcon className="size-8" />}
        title="Próximamente"
        description="Esta pantalla todavía se está construyendo. Vuelve pronto: estamos preparándola para ti."
      />
    </section>
  )
}
