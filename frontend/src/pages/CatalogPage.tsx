import { useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router";
import { listarAnuncios, obtenerOpciones } from "../api/catalogo";
import type { AnuncioResumen, OpcionesFiltro, Pagina } from "../api/types";
import { TarjetaAnuncio } from "../components/anuncios/TarjetaAnuncio";
import { TarjetaCarga } from "../components/anuncios/TarjetaCarga";
import { Button } from "../components/ui/Button";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorMessage } from "../components/ui/ErrorMessage";
import { Select } from "../components/ui/Select";
import { Spinner } from "../components/ui/Spinner";
import { TextField } from "../components/ui/TextField";
import { COMBUSTIBLES, TIPOS_CARROCERIA, TRANSMISIONES } from "../lib/anuncios";
import { cx } from "../lib/cx";

const ERROR_CATALOGO = "No se pudo cargar el catálogo. Intenta de nuevo.";

const ORDENES = [
  { value: "recientes", label: "Más recientes" },
  { value: "precio_asc", label: "Precio: menor a mayor" },
  { value: "precio_desc", label: "Precio: mayor a menor" },
  { value: "km_asc", label: "Menor kilometraje" },
  { value: "anio_desc", label: "Año: más nuevo" },
];

const CONDICIONES = [
  { value: "nuevo", label: "Nuevo" },
  { value: "usado", label: "Usado" },
];

/** Parámetros de filtro que acepta la URL (`specs/api.md`, `GET /api/anuncios`). */
const CAMPOS_FILTRO = [
  "q",
  "marca",
  "anio_min",
  "anio_max",
  "precio_min",
  "precio_max",
  "km_max",
  "tipo_carroceria",
  "transmision",
  "combustible",
  "condicion",
] as const;

type Filtros = Record<(typeof CAMPOS_FILTRO)[number], string>;

function filtrosDesde(params: URLSearchParams): Filtros {
  const filtros = {} as Filtros;
  for (const campo of CAMPOS_FILTRO) filtros[campo] = params.get(campo) ?? "";
  return filtros;
}

interface PanelFiltrosProps {
  inicial: Filtros;
  opciones: OpcionesFiltro | null;
  onAplicar: (filtros: Filtros) => void;
  onLimpiar: () => void;
}

/** Panel de filtros. Se vuelve a montar (con `key`) cada vez que cambia la URL, así sus campos siempre reflejan lo aplicado. */
function PanelFiltros({
  inicial,
  opciones,
  onAplicar,
  onLimpiar,
}: PanelFiltrosProps) {
  const [filtros, setFiltros] = useState<Filtros>(inicial);
  const hayAvanzados = [
    "anio_min",
    "anio_max",
    "precio_min",
    "precio_max",
    "km_max",
    "transmision",
    "combustible",
    "condicion",
  ].some((nombre) => inicial[nombre as keyof Filtros] !== "");
  const [masFiltros, setMasFiltros] = useState(hayAvanzados);

  const campo = (nombre: keyof Filtros) => ({
    name: nombre,
    value: filtros[nombre],
    onChange: (evento: { target: { value: string } }) =>
      setFiltros((actual) => ({ ...actual, [nombre]: evento.target.value })),
  });

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    onAplicar(filtros);
  }

  return (
    <form
      noValidate
      onSubmit={enviar}
      className="grid items-end gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-4"
    >
      <div className="sm:col-span-2">
        <TextField
          label="Buscar"
          type="search"
          placeholder="Marca, modelo…"
          maxLength={100}
          {...campo("q")}
        />
      </div>
      <Select
        label="Marca"
        placeholder="Todas"
        options={(opciones?.marcas ?? []).map((marca) => ({
          value: marca,
          label: marca,
        }))}
        {...campo("marca")}
      />
      <Select
        label="Tipo de carrocería"
        placeholder="Todos"
        options={TIPOS_CARROCERIA}
        {...campo("tipo_carroceria")}
      />
      <div className={masFiltros ? "contents" : "hidden"}>
        <TextField
          label="Año desde"
          type="number"
          inputMode="numeric"
          min={1980}
          max={2100}
          {...campo("anio_min")}
        />
        <TextField
          label="Año hasta"
          type="number"
          inputMode="numeric"
          min={1980}
          max={2100}
          {...campo("anio_max")}
        />
        <TextField
          label="Precio mínimo"
          type="number"
          inputMode="numeric"
          min={0}
          {...campo("precio_min")}
        />
        <TextField
          label="Precio máximo"
          type="number"
          inputMode="numeric"
          min={0}
          {...campo("precio_max")}
        />
        <TextField
          label="Kilometraje máximo"
          type="number"
          inputMode="numeric"
          min={0}
          {...campo("km_max")}
        />
        <Select
          label="Transmisión"
          placeholder="Todas"
          options={TRANSMISIONES}
          {...campo("transmision")}
        />
        <Select
          label="Combustible"
          placeholder="Todos"
          options={COMBUSTIBLES}
          {...campo("combustible")}
        />
        <Select
          label="Condición"
          placeholder="Todas"
          options={CONDICIONES}
          {...campo("condicion")}
        />
      </div>
      <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-4 lg:justify-end">
        <Button
          variant="secondary"
          aria-expanded={masFiltros}
          onClick={() => setMasFiltros((abierto) => !abierto)}
        >
          {masFiltros ? "Menos filtros" : "Más filtros"}
        </Button>
        <Button variant="secondary" onClick={onLimpiar}>
          Limpiar filtros
        </Button>
        <Button type="submit">Aplicar filtros</Button>
      </div>
    </form>
  );
}

/** Resultado de una petición, junto con la consulta a la que corresponde. */
type Resultado =
  | { consulta: string; tipo: "listo"; pagina: Pagina<AnuncioResumen> }
  | { consulta: string; tipo: "error" };

export function CatalogPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [opciones, setOpciones] = useState<OpcionesFiltro | null>(null);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [intento, setIntento] = useState(0);
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false);

  const filtros = filtrosDesde(searchParams);
  const orden = searchParams.get("orden") ?? "recientes";
  const page = searchParams.get("page") ?? "1";
  // La consulta completa: sirve para saber si el resultado guardado corresponde a la URL actual.
  const consulta = `${searchParams.toString()}#${intento}`;

  useEffect(() => {
    const controller = new AbortController();
    obtenerOpciones(controller.signal)
      .then((valores) => {
        if (!controller.signal.aborted) setOpciones(valores);
      })
      .catch(() => {
        // Sin opciones el filtro de marca queda vacío, pero el catálogo sigue funcionando.
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const params: Record<string, string> = {};
    for (const campo of CAMPOS_FILTRO)
      if (filtros[campo]) params[campo] = filtros[campo];
    params.orden = orden;
    params.page = page;
    listarAnuncios(params, controller.signal)
      .then((pagina) => {
        if (!controller.signal.aborted)
          setResultado({ consulta, tipo: "listo", pagina });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setResultado({ consulta, tipo: "error" });
      });
    return () => controller.abort();
    // `filtros` se recalcula en cada render; `consulta` ya resume todo lo que contiene.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [consulta]);

  const cargando = resultado?.consulta !== consulta;

  function aplicar(nuevos: Filtros) {
    const siguiente = new URLSearchParams();
    for (const campo of CAMPOS_FILTRO)
      if (nuevos[campo].trim()) siguiente.set(campo, nuevos[campo].trim());
    if (orden !== "recientes") siguiente.set("orden", orden);
    setSearchParams(siguiente);
    setFiltrosAbiertos(false);
  }

  function limpiar() {
    setSearchParams(new URLSearchParams());
    setFiltrosAbiertos(false);
  }

  function cambiarOrden(nuevo: string) {
    const siguiente = new URLSearchParams(searchParams);
    siguiente.delete("page");
    if (nuevo === "recientes") siguiente.delete("orden");
    else siguiente.set("orden", nuevo);
    setSearchParams(siguiente);
  }

  function irAPagina(numero: number) {
    const siguiente = new URLSearchParams(searchParams);
    if (numero <= 1) siguiente.delete("page");
    else siguiente.set("page", String(numero));
    setSearchParams(siguiente);
    window.scrollTo({ top: 0 });
  }

  const pagina =
    !cargando && resultado?.tipo === "listo" ? resultado.pagina : null;

  return (
    <div>
      <header className="rounded-3xl bg-asfalto-900 px-6 pt-8 pb-16 sm:px-10 sm:pt-10 sm:pb-20">
        <h1 className="max-w-3xl text-5xl leading-[0.9] font-bold text-white sm:text-6xl">
          Encuentra tu <span className="text-senal-400">próximo vehículo</span>
        </h1>
        <p className="mt-5 max-w-xl text-lg text-asfalto-300">
          Anuncios de vehículos nuevos y usados en Panamá, revisados antes de
          publicarse.
        </p>
      </header>

      <div className="-mt-10 px-3 sm:px-6">
        <aside aria-label="Filtros">
          <button
            type="button"
            aria-expanded={filtrosAbiertos}
            aria-controls="panel-filtros"
            onClick={() => setFiltrosAbiertos((abierto) => !abierto)}
            className="flex min-h-11 w-full items-center justify-between rounded-lg border border-asfalto-300 bg-white px-4 text-sm font-semibold text-asfalto-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-selva-700 lg:hidden"
          >
            Filtros
            <span aria-hidden="true">{filtrosAbiertos ? "−" : "+"}</span>
          </button>
          <div
            id="panel-filtros"
            className={cx(
              "mt-3 rounded-2xl bg-white p-5 shadow-xl shadow-asfalto-900/15 lg:mt-0 lg:block",
              filtrosAbiertos ? "block" : "hidden",
            )}
          >
            <PanelFiltros
              key={searchParams.toString()}
              inicial={filtros}
              opciones={opciones}
              onAplicar={aplicar}
              onLimpiar={limpiar}
            />
          </div>
        </aside>
      </div>

      <div className="mt-10">
        <section aria-label="Resultados" className="min-w-0">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <p aria-live="polite" className="text-asfalto-700">
              {pagina && (
                <>
                  <span className="numeros-tabulares font-display text-3xl font-bold text-asfalto-900">
                    {pagina.total.toLocaleString("en-US")}
                  </span>{" "}
                  {pagina.total === 1
                    ? "vehículo encontrado"
                    : "vehículos encontrados"}
                </>
              )}
            </p>
            <div className="w-full sm:w-64">
              <Select
                label="Ordenar por"
                options={ORDENES}
                value={orden}
                onChange={(evento) => cambiarOrden(evento.target.value)}
                className="mt-1"
              />
            </div>
          </div>

          <div className="mt-6">
            {cargando && (
              <>
                <Spinner />
                <ul aria-hidden="true" className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                  {Array.from({ length: 6 }, (_, i) => (
                    <TarjetaCarga key={i} />
                  ))}
                </ul>
              </>
            )}
            {!cargando && resultado?.tipo === "error" && (
              <ErrorMessage
                message={ERROR_CATALOGO}
                onRetry={() => setIntento((n) => n + 1)}
              />
            )}
            {pagina && pagina.items.length === 0 && (
              <EmptyState
                title="No encontramos vehículos con esos filtros."
                action={
                  <Button variant="secondary" onClick={limpiar}>
                    Limpiar filtros
                  </Button>
                }
              />
            )}
            {pagina && pagina.items.length > 0 && (
              <>
                <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                  {pagina.items.map((anuncio) => (
                    <TarjetaAnuncio key={anuncio.id} anuncio={anuncio} />
                  ))}
                </ul>
                <nav
                  aria-label="Paginación"
                  className="mt-8 flex items-center justify-between gap-4"
                >
                  <Button
                    variant="secondary"
                    disabled={pagina.page <= 1}
                    onClick={() => irAPagina(pagina.page - 1)}
                  >
                    Anterior
                  </Button>
                  <p className="text-sm font-medium text-asfalto-700">
                    Página {pagina.page} de {pagina.pages}
                  </p>
                  <Button
                    variant="secondary"
                    disabled={pagina.page >= pagina.pages}
                    onClick={() => irAPagina(pagina.page + 1)}
                  >
                    Siguiente
                  </Button>
                </nav>
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
