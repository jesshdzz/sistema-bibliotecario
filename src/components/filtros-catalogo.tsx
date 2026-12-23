import Form from "next/form";
import Link from "next/link";
import { Boton, clasesBoton } from "@/components/ui/boton";
import { Campo, Entrada, Selector } from "@/components/ui/campo";
import { Desplegable } from "@/components/ui/desplegable";
import { EntradaRestringida } from "@/components/ui/entrada-restringida";
import { Indicador } from "@/components/ui/movimiento";
import {
  type Busqueda,
  hayFiltros,
  ORDENES,
  ORDENES_INTERNOS,
  type opcionesFiltro,
  ordenEfectivo,
  rutaBusqueda,
} from "@/lib/busqueda";
import type { Admite } from "@/lib/formatos";

type Opciones = Awaited<ReturnType<typeof opcionesFiltro>>;
type Valores = { id: string; nombre: string }[];

const Lista = ({ vacia, valores }: { vacia: string; valores: Valores }) => (
  <>
    <option value="">{vacia}</option>
    {valores.map((v) => (
      <option key={v.id} value={v.id}>
        {v.nombre}
      </option>
    ))}
  </>
);

export const FiltroCategoria = ({
  b,
  opciones,
}: {
  b: Pick<Busqueda, "categoria">;
  opciones: Pick<Opciones, "categorias">;
}) => (
  <Campo etiqueta="Categoría">
    <Selector name="categoria" defaultValue={b.categoria ?? ""}>
      <Lista vacia="Todas" valores={opciones.categorias} />
    </Selector>
  </Campo>
);

/** Criterios de la búsqueda avanzada, con el nombre que llevan como filtro activo. */
const AVANZADOS = {
  titulo: "Título",
  materia: "Tema",
  editorial: "Editorial",
  autor: "Autor",
  coautor: "Coautor",
  traductor: "Traductor",
  editor: "Editor",
  coordinador: "Coordinador",
  colaborador: "Colaborador",
  lcc: "Clasificación",
  isbn: "ISBN",
  utm: "UTM",
  ficha: "Ficha",
  desde: "Publicado desde",
  hasta: "Publicado hasta",
  idioma: "Idioma",
  pais: "País",
  capturadoPor: "Capturado por",
  capturaDesde: "Capturado desde",
  capturaHasta: "Capturado hasta",
} as const;
type Avanzado = keyof typeof AVANZADOS;
const CAMPOS = Object.keys(AVANZADOS) as Avanzado[];

const Bloque = ({
  etiqueta,
  doble = false,
  children,
}: {
  etiqueta: string;
  /** Ocupa dos columnas de la búsqueda avanzada. */
  doble?: boolean;
  children: React.ReactNode;
}) => (
  <fieldset className={`min-w-0 ${doble ? "sm:col-span-2" : ""}`.trim()}>
    <legend className="font-semibold">{etiqueta}</legend>
    <div className={`grid gap-x-8 ${doble ? "sm:grid-cols-2" : ""}`.trim()}>
      {children}
    </div>
  </fieldset>
);

/** Criterios por campo, que se combinan entre sí. Cerrada tras buscar: lo usado se ve en los filtros activos. */
function BusquedaAvanzada({
  b,
  opciones,
}: {
  b: Busqueda;
  opciones: Opciones;
}) {
  const texto = (
    campo: Avanzado,
    etiqueta: string = AVANZADOS[campo],
    props: React.ComponentProps<typeof Entrada> = {},
  ) => (
    <Campo etiqueta={etiqueta}>
      <Entrada name={campo} defaultValue={b[campo]} {...props} />
    </Campo>
  );
  const restringido = (
    campo: Avanzado,
    admite: Admite,
    etiqueta: string,
    props: React.ComponentProps<typeof Entrada>,
  ) => (
    <Campo etiqueta={etiqueta}>
      <EntradaRestringida
        admite={admite}
        name={campo}
        defaultValue={b[campo]}
        {...props}
      />
    </Campo>
  );
  const lista = (campo: Avanzado, vacia: string, valores: Valores) =>
    valores.length > 0 && (
      <Campo etiqueta={AVANZADOS[campo]}>
        <Selector name={campo} defaultValue={b[campo] ?? ""}>
          <Lista vacia={vacia} valores={valores} />
        </Selector>
      </Campo>
    );
  const anio = { type: "number", min: 1000, max: 2999, placeholder: "Año" };
  return (
    <details className="despliega">
      <summary className="w-fit cursor-pointer py-3 text-sm font-semibold">
        Búsqueda avanzada
      </summary>
      <div className={b.interno ? "py-3" : "tarjeta p-5 text-base-content"}>
        <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
          <Bloque etiqueta="Obra">
            {texto("titulo")}
            {texto("materia", "Materia o tema")}
            {texto("editorial", "Editorial o pie de imprenta")}
          </Bloque>
          <Bloque etiqueta="Códigos">
            {texto("lcc", undefined, { mono: true, placeholder: "QA76.73" })}
            {restringido("isbn", "isbn", "ISBN", { mono: true })}
            {restringido("utm", "digitos", "Número UTM", { mono: true })}
            {b.interno &&
              restringido("ficha", "digitos", "Número de ficha", {
                mono: true,
              })}
          </Bloque>
          <Bloque etiqueta="Personas" doble>
            {texto("autor")}
            {texto("coautor")}
            {texto("traductor")}
            {texto("editor")}
            {texto("coordinador")}
            <Campo
              etiqueta="Colaboradores"
              ayuda="Compilador, asesor, ilustrador, prólogo, prefacio o introducción"
            >
              <Entrada name="colaborador" defaultValue={b.colaborador} />
            </Campo>
          </Bloque>
          <Bloque etiqueta="Publicación" doble>
            {restringido("desde", "digitos", "Desde", anio)}
            {restringido("hasta", "digitos", "Hasta", anio)}
            {lista("idioma", "Todos", opciones.idiomas)}
            {lista("pais", "Todos", opciones.paises)}
          </Bloque>
          {b.interno && (
            <Bloque etiqueta="Captura" doble>
              {texto("capturaDesde", "Desde", { type: "date" })}
              {texto("capturaHasta", "Hasta", { type: "date" })}
              {lista("capturadoPor", "Cualquiera", opciones.capturistas)}
            </Bloque>
          )}
        </div>
        <div className="mt-4 flex justify-end">
          <Boton type="submit">Buscar</Boton>
        </div>
      </div>
    </details>
  );
}

// El público va sobre la banda oscura de la portada; el del personal, en tarjeta como los demás buscadores del panel.
const ASPECTO = {
  publico: {
    form: "",
    fila: "flex flex-col gap-2 sm:flex-row",
    entrada: "w-full min-w-0 text-base-content sm:flex-1",
    color: "secondary",
    tamano: "lg",
  },
  interno: {
    form: "tarjeta px-4 pt-4 pb-1",
    fila: "flex flex-wrap gap-3",
    entrada: "min-w-0 grow basis-64",
    color: "primary",
    tamano: "md",
  },
} as const;

/** Caja de búsqueda con la avanzada debajo. */
export function Buscador({
  base,
  b,
  opciones,
  placeholder,
}: {
  /** Ruta de la página de resultados. */
  base: string;
  b: Busqueda;
  opciones: Opciones;
  placeholder: string;
}) {
  const aspecto = ASPECTO[b.interno ? "interno" : "publico"];
  return (
    // key: al cambiar la búsqueda se vuelve a montar y los campos coinciden con la URL
    <div key={JSON.stringify(b)}>
      <Form action={base} className={aspecto.form}>
        {/* Se eligen fuera del formulario: van ocultos para que una búsqueda nueva los conserve. */}
        {(["categoria", "disponibles", "orden"] as const).map(
          (c) =>
            b[c] && (
              <input key={c} type="hidden" name={c} defaultValue={b[c]} />
            ),
        )}
        <div className={aspecto.fila}>
          <Entrada
            type="search"
            name="q"
            tamano={aspecto.tamano}
            aria-label="Buscar"
            defaultValue={b.q}
            placeholder={placeholder}
            className={aspecto.entrada}
          />
          <Boton type="submit" color={aspecto.color} tamano={aspecto.tamano}>
            Buscar
          </Boton>
        </div>
        <BusquedaAvanzada b={b} opciones={opciones} />
      </Form>
    </div>
  );
}

/** Lo que se ajusta sobre los resultados con un clic: categoría, disponibles, orden y quitar filtros. */
export function BarraResultados({
  base,
  b,
  opciones,
  total,
}: {
  base: string;
  b: Busqueda;
  opciones: Opciones;
  total: number;
}) {
  const con = (cambio: Partial<Busqueda>) =>
    rutaBusqueda(base, { ...b, ...cambio }, 1);

  // Sin texto no hay relevancia: no se ofrece, y el menú dice qué orden la sustituye.
  const automatico = ordenEfectivo({ ...b, orden: undefined });
  const { relevancia, ...fijos } = ORDENES;
  const ordenes: Record<string, string> = {
    ...(automatico === "relevancia" && { relevancia }),
    ...fijos,
    ...(b.interno && ORDENES_INTERNOS),
  };
  const orden = ordenEfectivo(b);

  const nombre = (valores: Valores, id?: string) =>
    valores.find((v) => v.id === id)?.nombre ?? id;
  const valorDe = (c: Avanzado) =>
    c === "idioma"
      ? nombre(opciones.idiomas, b.idioma)
      : c === "pais"
        ? nombre(opciones.paises, b.pais)
        : c === "capturadoPor"
          ? nombre(opciones.capturistas, b.capturadoPor)
          : b[c];
  const activos: [keyof Busqueda, string][] = [
    ...(b.disponibles
      ? [["disponibles", "Solo disponibles"] as [keyof Busqueda, string]]
      : []),
    ...CAMPOS.filter((c) => b[c]).map((c): [keyof Busqueda, string] => [
      c,
      `${AVANZADOS[c]}: ${valorDe(c)}`,
    ]),
  ];

  return (
    <div className="space-y-4">
      <nav aria-label="Categoría" className="-mx-3 overflow-x-auto">
        <div className="tabs tabs-border w-max flex-nowrap">
          {[{ id: undefined, nombre: "Todas" }, ...opciones.categorias].map(
            (c) => {
              const activa = b.categoria === c.id;
              return (
                <Link
                  key={c.nombre}
                  href={con({ categoria: c.id })}
                  aria-current={activa || undefined}
                  className={`tab before:hidden ${activa ? "tab-active font-semibold text-primary" : "text-base-content/70"}`}
                >
                  {c.nombre}
                  {activa && (
                    <Indicador
                      nombre="pestana-activa"
                      className="inset-x-(--tab-p) bottom-0 h-0.75 rounded-field bg-primary"
                    />
                  )}
                </Link>
              );
            },
          )}
        </div>
      </nav>

      <div className="flex flex-wrap items-center gap-3">
        <p className="wrap-anywhere">
          <strong className="font-semibold">
            {total.toLocaleString("es-MX")}
          </strong>{" "}
          {total === 1 ? "título" : "títulos"}
          {b.q && ` para «${b.q}»`}
        </p>
        {hayFiltros(b) && (
          <Boton href={base} variante="texto">
            Limpiar
          </Boton>
        )}
        <div className="flex w-full flex-wrap gap-3 sm:ml-auto sm:w-auto">
          {!b.disponibles && (
            <Boton
              href={con({ disponibles: "1" })}
              variante="contorno"
              color="neutral"
            >
              Solo disponibles
            </Boton>
          )}
          {/* key: al elegir otro orden se cierra */}
          <Desplegable
            key={orden}
            className="grow"
            control={clasesBoton({
              variante: "contorno",
              color: "neutral",
              className: "w-full whitespace-nowrap",
            })}
            etiqueta={
              <>
                Orden: {ordenes[orden]}
                <span aria-hidden="true">▾</span>
              </>
            }
          >
            <ul className="menu max-h-[60dvh] w-full flex-nowrap overflow-y-auto p-0">
              {Object.entries(ordenes).map(([valor, etiqueta]) => (
                <li key={valor}>
                  <Link
                    href={con({
                      orden: valor === automatico ? undefined : valor,
                    })}
                    aria-current={valor === orden || undefined}
                    className={
                      valor === orden ? "bg-primary text-primary-content" : ""
                    }
                  >
                    {etiqueta}
                  </Link>
                </li>
              ))}
            </ul>
          </Desplegable>
        </div>
      </div>

      {activos.length > 0 && (
        <ul aria-label="Filtros activos" className="flex flex-wrap gap-2">
          {activos.map(([c, texto]) => (
            <li key={c} className="max-w-full">
              <Boton
                href={con({ [c]: undefined })}
                variante="contorno"
                color="neutral"
                tamano="sm"
                className="max-w-full flex-nowrap"
              >
                <span className="sr-only">Quitar filtro </span>
                <span className="truncate">{texto}</span>
                <span aria-hidden="true">✕</span>
              </Boton>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
