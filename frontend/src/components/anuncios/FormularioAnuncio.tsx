import { useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
import type { AnuncioEntrada } from '../../api/types'
import { COMBUSTIBLES, CONDICIONES, TIPOS_CARROCERIA, TRANSMISIONES } from '../../lib/anuncios'
import {
  ORDEN_CAMPOS,
  VALORES_VACIOS,
  entradaDesdeValores,
  validarAnuncio,
  type CampoAnuncio,
  type ErroresAnuncio,
  type ValoresAnuncio,
} from '../../lib/validarAnuncio'
import { Aviso } from '../ui/Aviso'
import { Button } from '../ui/Button'
import { ErrorMessage } from '../ui/ErrorMessage'
import { Select } from '../ui/Select'
import { TextArea } from '../ui/TextArea'
import { TextField } from '../ui/TextField'
import { CaracteristicasEditor } from './CaracteristicasEditor'
import { SeccionFormulario } from './SeccionFormulario'

interface FormularioAnuncioProps {
  /** Valores con los que arranca el formulario (al editar). Vacío al publicar. */
  valoresIniciales?: ValoresAnuncio
  /** Texto del botón de envío: «Publicar anuncio» o «Guardar cambios». */
  textoBoton: string
  enviando?: boolean
  /** Se llama con los datos ya validados y listos para la API. No se llama si hay errores. */
  onSubmit: (entrada: AnuncioEntrada) => void
  /** Sección «Fotos»: cambia entre publicar (archivos locales) y editar (fotos en el servidor). */
  fotos: ReactNode
  /** Error de la API; se muestra junto al botón y los datos escritos se conservan. */
  error?: string | null
  /** Mensaje de éxito que se muestra junto al botón. */
  exito?: string | null
  /** Se llama cuando el usuario cambia algún dato (por ejemplo, para quitar el mensaje de éxito). */
  onCambio?: () => void
}

/**
 * Formulario de un anuncio, compartido por `/publicar` y `/anuncios/:id/editar`. Valida en el
 * navegador (RN-17) antes de llamar a `onSubmit`; las fotos las maneja quien lo usa.
 */
export function FormularioAnuncio({
  valoresIniciales = VALORES_VACIOS,
  textoBoton,
  enviando = false,
  onSubmit,
  fotos,
  error,
  exito,
  onCambio,
}: FormularioAnuncioProps) {
  const formRef = useRef<HTMLFormElement>(null)
  const [valores, setValores] = useState<ValoresAnuncio>(valoresIniciales)
  const [errores, setErrores] = useState<ErroresAnuncio>({})

  function cambiar(campo: CampoAnuncio, valor: string) {
    // El valor de cada lista sale de sus opciones, así que siempre es uno de los permitidos.
    setValores((actuales) => ({ ...actuales, [campo]: valor }) as ValoresAnuncio)
    // El error de un campo deja de valer en cuanto se cambia. Condición y kilometraje van juntos
    // por la regla de los vehículos nuevos.
    setErrores((actuales) => ({
      ...actuales,
      [campo]: undefined,
      ...(campo === 'condicion' ? { kilometraje: undefined } : {}),
    }))
    onCambio?.()
  }

  function cambiarCaracteristicas(caracteristicas: string[]) {
    setValores((actuales) => ({ ...actuales, caracteristicas }))
    onCambio?.()
  }

  function enfocar(campo: CampoAnuncio) {
    const elemento = formRef.current?.elements.namedItem(campo)
    if (elemento instanceof HTMLElement) elemento.focus()
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nuevos = validarAnuncio(valores)
    setErrores(nuevos)
    const primero = ORDEN_CAMPOS.find((campo) => nuevos[campo])
    if (primero) {
      enfocar(primero)
      return
    }
    onSubmit(entradaDesdeValores(valores))
  }

  /** Propiedades comunes de cada campo: nombre, valor, error y cambio. */
  const campo = (nombre: CampoAnuncio) => ({
    name: nombre,
    required: true,
    value: valores[nombre],
    error: errores[nombre],
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      cambiar(nombre, event.target.value),
  })

  return (
    <form ref={formRef} noValidate onSubmit={handleSubmit} className="space-y-6">
      <div className="grid items-start gap-6 lg:grid-cols-3">
        <SeccionFormulario
          titulo="Datos del vehículo"
          descripcion="Lo que los compradores ven primero en tu anuncio."
          className="lg:col-span-2"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Marca" {...campo('marca')} />
            <TextField label="Modelo" {...campo('modelo')} />
            <TextField label="Año" type="number" inputMode="numeric" step={1} {...campo('anio')} />
            <TextField label="Color" {...campo('color')} />
            <Select
              label="Tipo de carrocería"
              placeholder="Selecciona una opción"
              options={TIPOS_CARROCERIA}
              {...campo('tipo_carroceria')}
            />
            <Select
              label="Transmisión"
              placeholder="Selecciona una opción"
              options={TRANSMISIONES}
              {...campo('transmision')}
            />
            <Select
              label="Combustible"
              placeholder="Selecciona una opción"
              options={COMBUSTIBLES}
              {...campo('combustible')}
            />
            <TextField label="Ubicación" {...campo('ubicacion')} />
          </div>
        </SeccionFormulario>

        <SeccionFormulario
          titulo="Precio y estado"
          descripcion="El precio va en dólares y sin decimales."
        >
          <div className="grid gap-4">
            <TextField
              label="Precio (USD)"
              type="number"
              inputMode="numeric"
              step={1}
              {...campo('precio')}
            />
            <TextField
              label="Kilometraje (km)"
              type="number"
              inputMode="numeric"
              step={1}
              {...campo('kilometraje')}
            />
            <Select
              label="Condición"
              placeholder="Selecciona una opción"
              options={CONDICIONES}
              {...campo('condicion')}
            />
          </div>
        </SeccionFormulario>
      </div>

      <SeccionFormulario
        titulo="Fotos"
        descripcion="Las buenas fotos venden más rápido. La primera será la portada."
      >
        {fotos}
      </SeccionFormulario>

      <SeccionFormulario
        titulo="Descripción"
        descripcion="Cuenta el historial, el estado y todo lo que quieras destacar."
      >
        <TextArea label="Descripción" rows={6} {...campo('descripcion')} />
        <CaracteristicasEditor
          valores={valores.caracteristicas}
          onChange={cambiarCaracteristicas}
        />
      </SeccionFormulario>

      <div className="space-y-4">
        {error && <ErrorMessage message={error} />}
        {exito && (
          <Aviso tono="exito" role="status">
            {exito}
          </Aviso>
        )}
        <div className="flex justify-end">
          <Button
            type="submit"
            className="w-full sm:w-auto sm:min-w-52"
            disabled={enviando}
            aria-busy={enviando}
          >
            {textoBoton}
          </Button>
        </div>
      </div>
    </form>
  )
}
