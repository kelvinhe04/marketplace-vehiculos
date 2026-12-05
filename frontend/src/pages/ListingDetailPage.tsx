import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { obtenerAnuncio } from "../api/anuncios";
import { ApiError } from "../api/client";
import type { AnuncioDetalle } from "../api/types";
import { BotonComparar } from "../components/anuncios/BotonComparar";
import { BotonFavorito } from "../components/anuncios/BotonFavorito";
import { Placa } from "../components/anuncios/Placa";
import { Aviso } from "../components/ui/Aviso";
import { buttonClasses } from "../components/ui/buttonStyles";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorMessage } from "../components/ui/ErrorMessage";
import { FotoCompleta } from "../components/ui/FotoCompleta";
import { CarIcon } from "../components/ui/icons";
import { Spinner } from "../components/ui/Spinner";
import {
  COMBUSTIBLES,
  ETIQUETAS_ESTADO,
  TIPOS_CARROCERIA,
  TRANSMISIONES,
  tituloAnuncio,
} from "../lib/anuncios";
import { cx } from "../lib/cx";
import { mensajeDeError } from "../lib/errores";
import { urlFoto } from "../lib/fotos";
import { formatearKm, formatearPrecio } from "../lib/formato";

type Carga =
  | { tipo: "cargando" }
  | { tipo: "listo"; anuncio: AnuncioDetalle }
  | { tipo: "no-encontrado" }
  | { tipo: "error"; mensaje: string };

const etiqueta = (
  lista: ReadonlyArray<{ value: string; label: string }>,
  valor: string,
) => lista.find((opcion) => opcion.value === valor)?.label ?? valor;

export function ListingDetailPage() {
  const { id = "" } = useParams();
  // `key` reinicia la carga si se pasa de un anuncio a otro sin salir de la página.
  return <CargaDelAnuncio key={id} id={id} />;
}

function CargaDelAnuncio({ id }: { id: string }) {
  const [carga, setCarga] = useState<Carga>({ tipo: "cargando" });
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    obtenerAnuncio(id, controller.signal)
      .then((anuncio) => {
        if (!controller.signal.aborted) setCarga({ tipo: "listo", anuncio });
      })
      .catch((fallo: unknown) => {
        if (controller.signal.aborted) return;
        if (fallo instanceof ApiError && fallo.status === 404) {
          setCarga({ tipo: "no-encontrado" });
        } else {
          setCarga({
            tipo: "error",
            mensaje: mensajeDeError(
              fallo,
              "No se pudo cargar el anuncio. Intenta de nuevo.",
            ),
          });
        }
      });
    return () => controller.abort();
  }, [id, intento]);

  switch (carga.tipo) {
    case "cargando":
      return <Spinner />;
    case "no-encontrado":
      return (
        <EmptyState
          title="Anuncio no encontrado"
          description="Puede que ya no esté publicado."
          action={
            <Link to="/" className={buttonClasses({ variant: "secondary" })}>
              Volver al catálogo
            </Link>
          }
        />
      );
    case "error":
      return (
        <ErrorMessage
          message={carga.mensaje}
          onRetry={() => {
            setCarga({ tipo: "cargando" });
            setIntento((n) => n + 1);
          }}
        />
      );
    case "listo":
      return <Detalle anuncio={carga.anuncio} />;
  }
}

function Galeria({ anuncio }: { anuncio: AnuncioDetalle }) {
  const [elegida, setElegida] = useState(0);
  const fotos = anuncio.fotos;
  const titulo = tituloAnuncio(anuncio);

  if (fotos.length === 0) {
    return (
      <div
        aria-hidden="true"
        className="flex aspect-[4/3] items-center justify-center rounded-xl bg-asfalto-100 text-asfalto-300"
      >
        <CarIcon className="size-24" />
      </div>
    );
  }

  return (
    <div>
      <div className="relative aspect-video overflow-hidden rounded-2xl bg-white shadow-card">
        {/* Todas las fotos van apiladas y la elegida se cruza con las demás con un fundido. */}
        {fotos.map((foto, indice) => (
          <FotoCompleta
            key={foto.id}
            src={urlFoto(foto.url)}
            alt={indice === elegida ? `${titulo}, foto ${indice + 1} de ${fotos.length}` : ''}
            className={cx(
              "transition-opacity duration-500 ease-in-out motion-reduce:transition-none",
              indice === elegida ? "opacity-100" : "opacity-0",
            )}
          />
        ))}
      </div>
      {fotos.length > 1 && (
        <ul className="mt-3 grid grid-cols-5 gap-2 sm:grid-cols-6">
          {fotos.map((foto, indice) => (
            <li key={foto.id}>
              <button
                type="button"
                aria-label={`Ver foto ${indice + 1}`}
                aria-pressed={indice === elegida}
                onClick={() => setElegida(indice)}
                onMouseEnter={() => setElegida(indice)}
                onFocus={() => setElegida(indice)}
                className={cx(
                  "block w-full overflow-hidden rounded-lg border-2 transition-all duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-selva-700",
                  indice === elegida
                    ? "border-senal-500"
                    : "border-transparent opacity-70 hover:opacity-100",
                )}
              >
                <div className="relative aspect-video w-full overflow-hidden">
                  <FotoCompleta src={urlFoto(foto.url)} />
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Detalle({ anuncio }: { anuncio: AnuncioDetalle }) {
  const ficha: Array<[string, string]> = [
    ["Año", String(anuncio.anio)],
    ["Kilometraje", formatearKm(anuncio.kilometraje)],
    ["Condición", anuncio.condicion === "nuevo" ? "Nuevo" : "Usado"],
    ["Tipo de carrocería", etiqueta(TIPOS_CARROCERIA, anuncio.tipo_carroceria)],
    ["Transmisión", etiqueta(TRANSMISIONES, anuncio.transmision)],
    ["Combustible", etiqueta(COMBUSTIBLES, anuncio.combustible)],
    ["Color", anuncio.color],
    ["Ubicación", anuncio.ubicacion],
  ];
  const { vendedor } = anuncio;

  return (
    <article>
      <Link
        to="/"
        className="rounded text-sm font-semibold text-selva-700 hover:text-selva-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-selva-700"
      >
        Volver al catálogo
      </Link>

      {anuncio.estado !== "aprobado" && (
        <Aviso tono="advertencia" role="status" className="mt-4">
          <p>
            Este anuncio no es público. Estado:{" "}
            {ETIQUETAS_ESTADO[anuncio.estado]}
          </p>
          {anuncio.estado === "rechazado" && anuncio.motivo_rechazo && (
            <p className="mt-1">Motivo del rechazo: {anuncio.motivo_rechazo}</p>
          )}
        </Aviso>
      )}

      <div className="mt-6 grid gap-8 lg:grid-cols-[3fr_2fr]">
        <div className="space-y-10">
          <Galeria key={anuncio.id} anuncio={anuncio} />
          <div className="grid gap-8">
            {anuncio.caracteristicas.length > 0 && (
              <section aria-labelledby="caracteristicas">
                <h2
                  id="caracteristicas"
                  className="font-display text-2xl font-bold text-asfalto-900"
                >
                  Características
                </h2>
                <ul className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2">
                  {anuncio.caracteristicas.map((texto) => (
                    <li
                      key={texto}
                      className="flex items-start gap-3 text-asfalto-800"
                    >
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 20 20"
                        className="mt-0.5 size-5 shrink-0 rounded-full bg-senal-400 p-1 text-asfalto-900"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M4 10.5l4 4 8-9" />
                      </svg>
                      <span>{texto}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <section aria-labelledby="descripcion">
              <h2
                id="descripcion"
                className="font-display text-2xl font-bold text-asfalto-900"
              >
                Descripción
              </h2>
              <p className="mt-3 leading-relaxed whitespace-pre-line text-asfalto-800">
                {anuncio.descripcion}
              </p>
            </section>
          </div>
        </div>

        <div className="space-y-6">
          <header>
            <Placa>{anuncio.condicion === "nuevo" ? "Nuevo" : "Usado"}</Placa>
            <h1 className="mt-3 text-4xl leading-none font-bold text-asfalto-900 sm:text-5xl">
              {tituloAnuncio(anuncio)}
            </h1>
            <p className="numeros-tabulares mt-3 font-display text-5xl font-bold text-asfalto-900">
              {formatearPrecio(anuncio.precio)}
            </p>
          </header>

          {anuncio.estado === "aprobado" && (
            <div className="flex items-center gap-3">
              <BotonComparar id={anuncio.id} />
              <BotonFavorito id={anuncio.id} />
            </div>
          )}

          <section
            aria-labelledby="contacto"
            className="rounded-xl bg-asfalto-900 p-5 text-white"
          >
            <h2 id="contacto" className="font-display text-2xl font-bold">
              Contactar al vendedor
            </h2>
            <p className="mt-2">
              <Link
                to={`/vendedores/${vendedor.id}`}
                className="rounded font-semibold text-senal-300 hover:text-senal-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-senal-400"
              >
                {vendedor.nombre}
              </Link>
            </p>
            <ul className="mt-3 space-y-1.5 text-asfalto-100">
              <li>
                <a
                  href={`tel:${vendedor.telefono}`}
                  className="rounded hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-senal-400"
                >
                  {vendedor.telefono}
                </a>
              </li>
              <li>
                <a
                  href={`mailto:${vendedor.email}`}
                  className="rounded break-all hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-senal-400"
                >
                  {vendedor.email}
                </a>
              </li>
            </ul>
          </section>

          <section aria-labelledby="ficha">
            <h2
              id="ficha"
              className="font-display text-2xl font-bold text-asfalto-900"
            >
              Ficha técnica
            </h2>
            <dl className="mt-2 divide-y divide-asfalto-200 rounded-xl border border-asfalto-200 bg-white">
              {ficha.map(([nombre, valor]) => (
                <div
                  key={nombre}
                  className="flex justify-between gap-4 px-4 py-2.5 text-sm"
                >
                  <dt className="text-asfalto-600">{nombre}</dt>
                  <dd className="text-right font-semibold text-asfalto-900">
                    {valor}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </div>
    </article>
  );
}
