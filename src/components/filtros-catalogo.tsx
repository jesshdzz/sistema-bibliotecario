import { Campo, Entrada, Selector } from "@/components/ui/campo";
import {
  type Busqueda,
  ORDENES,
  ORDENES_INTERNOS,
  type opcionesFiltro,
  ordenEfectivo,
} from "@/lib/busqueda";

type Opciones = Awaited<ReturnType<typeof opcionesFiltro>>;

const Lista = ({
  vacia,
  valores,
}: {
  vacia: string;
  valores: { id: string; nombre: string }[];
}) => (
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

export function FiltroOrden({ b }: { b: Busqueda }) {
  const ordenes = { ...ORDENES, ...(b.interno && ORDENES_INTERNOS) };
  // Sin texto no hay relevancia: la opción dice qué orden la sustituye, y conserva su valor para cuando se escriba algo.
  const automatico = ordenEfectivo({ ...b, orden: undefined });
  if (automatico !== "relevancia")
    ordenes.relevancia = `Automático (${automatico === "ficha" ? "ficha" : "título"})`;
  return (
    <Campo etiqueta="Ordenar por">
      <Selector name="orden" defaultValue={b.orden ?? "relevancia"}>
        {Object.entries(ordenes).map(([valor, etiqueta]) => (
          <option key={valor} value={valor}>
            {etiqueta}
          </option>
        ))}
      </Selector>
    </Campo>
  );
}

const AVANZADOS = [
  "titulo",
  "autor",
  "coautor",
  "colaborador",
  "traductor",
  "editor",
  "coordinador",
  "materia",
  "editorial",
  "lcc",
  "isbn",
  "utm",
  "idioma",
  "pais",
  "desde",
  "hasta",
  "ficha",
  "capturadoPor",
  "capturaDesde",
  "capturaHasta",
] as const;

/** Criterios por campo, que se combinan entre sí; abierta si la búsqueda actual usa alguno. */
export function BusquedaAvanzada({
  b,
  opciones,
  className = "",
}: {
  b: Busqueda;
  opciones: Opciones;
  /** Sólo layout de los campos. */
  className?: string;
}) {
  const texto = (
    campo: (typeof AVANZADOS)[number],
    etiqueta: string,
    props: React.ComponentProps<typeof Entrada> = {},
  ) => (
    <Campo etiqueta={etiqueta}>
      <Entrada name={campo} defaultValue={b[campo]} {...props} />
    </Campo>
  );
  const anio = { type: "number", min: 1000, max: 2999 };
  return (
    <details open={AVANZADOS.some((c) => b[c])}>
      <summary className="cursor-pointer py-1 text-sm font-semibold">
        Búsqueda avanzada
      </summary>
      <div className={className}>
        {texto("titulo", "Título")}
        {texto("autor", "Autor")}
        {texto("coautor", "Coautor")}
        <Campo
          etiqueta="Colaboradores"
          ayuda="Compilador, asesor, ilustrador, prólogo, prefacio o introducción"
        >
          <Entrada name="colaborador" defaultValue={b.colaborador} />
        </Campo>
        {texto("traductor", "Traductor")}
        {texto("editor", "Editor")}
        {texto("coordinador", "Coordinador")}
        {texto("materia", "Materia o tema")}
        {texto("editorial", "Editorial o pie de imprenta")}
        {texto("lcc", "Clasificación", { mono: true, placeholder: "QA76.73" })}
        {texto("isbn", "ISBN", { mono: true })}
        {texto("utm", "Número UTM", { mono: true })}
        {texto("desde", "Publicado desde", { ...anio, placeholder: "Año" })}
        {texto("hasta", "Publicado hasta", { ...anio, placeholder: "Año" })}
        {opciones.idiomas.length > 0 && (
          <Campo etiqueta="Idioma">
            <Selector name="idioma" defaultValue={b.idioma ?? ""}>
              <Lista vacia="Todos" valores={opciones.idiomas} />
            </Selector>
          </Campo>
        )}
        {opciones.paises.length > 0 && (
          <Campo etiqueta="País">
            <Selector name="pais" defaultValue={b.pais ?? ""}>
              <Lista vacia="Todos" valores={opciones.paises} />
            </Selector>
          </Campo>
        )}
        {b.interno && (
          <>
            {texto("ficha", "Número de ficha", { mono: true, type: "number" })}
            <Campo etiqueta="Capturado por">
              <Selector name="capturadoPor" defaultValue={b.capturadoPor ?? ""}>
                <Lista vacia="Cualquiera" valores={opciones.capturistas} />
              </Selector>
            </Campo>
            {texto("capturaDesde", "Capturado desde", { type: "date" })}
            {texto("capturaHasta", "Capturado hasta", { type: "date" })}
          </>
        )}
      </div>
    </details>
  );
}
