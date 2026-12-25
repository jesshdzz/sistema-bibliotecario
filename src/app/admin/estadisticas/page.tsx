import type { Metadata } from "next";
import Form from "next/form";
import { FiltroCategoria } from "@/components/filtros-catalogo";
import { Boton } from "@/components/ui/boton";
import { Campo, Entrada, Grupo, Opcion, Selector } from "@/components/ui/campo";
import {
  etiquetaEstado,
  InsigniaEstado,
} from "@/components/ui/insignia-estado";
import { Fundido } from "@/components/ui/movimiento";
import { Encabezado, Seccion } from "@/components/ui/pagina";
import { Cifra, Vacio } from "@/components/ui/tarjeta";
import { estadoEjemplar, modalidadPrestamo } from "@/db/schema";
import { MODALIDADES, type Modalidad } from "@/lib/biblioteca";
import { opcionesFiltro } from "@/lib/busqueda";
import {
  estadisticasAcervo,
  leerFiltros,
  VISTAS,
  type Vista,
} from "@/lib/estadisticas";
import { puede } from "@/lib/permisos";
import { exigir } from "@/lib/sesion";

export const metadata: Metadata = { title: "Estadísticas" };

const porcentaje = (fraccion: number) => `${Math.round(fraccion * 100)} %`;
const numero = (n: number) => n.toLocaleString("es-MX");

const CLASES: Record<string, string> = {
  A: "Obras generales",
  B: "Filosofía, psicología y religión",
  C: "Ciencias auxiliares de la historia",
  D: "Historia universal",
  E: "Historia de América",
  F: "Historia local de América",
  G: "Geografía, antropología y recreación",
  H: "Ciencias sociales",
  J: "Ciencias políticas",
  K: "Derecho",
  L: "Educación",
  M: "Música",
  N: "Bellas artes",
  P: "Lengua y literatura",
  Q: "Ciencia",
  R: "Medicina",
  S: "Agricultura",
  T: "Tecnología",
  U: "Ciencia militar",
  V: "Ciencia naval",
  Z: "Bibliografía y bibliotecología",
};

const MESES = "ene feb mar abr may jun jul ago sep oct nov dic".split(" ");

function Grafica({
  titulo,
  nota,
  ancha = false,
  children,
}: {
  titulo: string;
  nota: string;
  ancha?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section
      className={`tarjeta min-w-0 p-5 ${ancha ? "lg:col-span-2" : ""}`.trim()}
    >
      <h3 className="text-lg font-semibold">{titulo}</h3>
      <p className="mb-5 text-sm text-base-content/70">{nota}</p>
      {children}
    </section>
  );
}

const SinDatos = () => (
  <p className="text-base-content/70">No hay datos con estos filtros.</p>
);

function Barra({
  etiqueta,
  valor,
  max,
  nota,
}: {
  etiqueta: React.ReactNode;
  valor: number;
  max: number;
  nota?: string;
}) {
  return (
    <li>
      <div className="flex items-baseline justify-between gap-3">
        <span>{etiqueta}</span>
        <span className="whitespace-nowrap font-medium tabular-nums">
          {nota && (
            <span className="mr-2 font-normal text-base-content/70">
              {nota}
            </span>
          )}
          {numero(valor)}
        </span>
      </div>
      <div
        aria-hidden="true"
        className="mt-1.5 h-2.5 crece origin-left rounded-r bg-primary [--desde:0_1]"
        style={{ width: `${(valor / max) * 100}%` }}
      />
    </li>
  );
}

type Fila = { clave: React.Key; etiqueta: React.ReactNode; total: number };

function Barras({
  filas,
  dosColumnas = false,
}: {
  filas: Fila[];
  dosColumnas?: boolean;
}) {
  if (!filas.length) return <SinDatos />;
  const max = Math.max(1, ...filas.map((f) => f.total));
  return (
    <ul
      className={
        dosColumnas ? "grid gap-x-10 gap-y-4 sm:grid-cols-2" : "space-y-4"
      }
    >
      {filas.map(({ clave, etiqueta, total }) => (
        <Barra key={clave} etiqueta={etiqueta} valor={total} max={max} />
      ))}
    </ul>
  );
}

const MAX_COLUMNAS = 36;

function Columnas({ filas }: { filas: Fila[] }) {
  if (!filas.length) return <SinDatos />;
  const max = Math.max(1, ...filas.map((f) => f.total));
  const compacta = filas.length > MAX_COLUMNAS / 2;
  const giro = compacta ? "rotate-180 [writing-mode:vertical-rl]" : "";
  const largo = Math.max(...filas.map((f) => String(f.etiqueta).length));
  return (
    <>
      {filas.length > 8 && (
        <p className="mb-3 text-sm text-base-content/70 sm:hidden">
          Desliza la gráfica para ver las columnas anteriores.
        </p>
      )}
      <div className="flex flex-row-reverse overflow-x-auto">
        <ol className="flex min-w-full flex-none">
          {filas.map(({ clave, etiqueta, total }) => (
            <li
              key={clave}
              className={`flex flex-1 flex-col-reverse items-center ${compacta ? "min-w-4" : "min-w-8"}`}
            >
              <span
                className="flex w-full items-start justify-center border-t border-base-300 pt-1.5 text-center text-xs text-base-content/70"
                style={
                  compacta ? { height: `calc(${largo}ch + 1rem)` } : undefined
                }
              >
                <span className={giro}>{etiqueta}</span>
              </span>
              <div
                aria-hidden="true"
                className={`crece origin-bottom rounded-t bg-primary [--desde:1_0] ${compacta ? "w-3" : "w-5"}`}
                style={{ height: (total / max) * 200 }}
              />
              <span
                className={`mb-1 text-xs font-medium tabular-nums ${giro}`.trim()}
              >
                {numero(total)}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </>
  );
}

export default async function Estadisticas({
  searchParams,
}: PageProps<"/admin/estadisticas">) {
  const usuario = await exigir("informes");
  const personal = puede(usuario.rol, "personal");
  const f = leerFiltros(await searchParams, personal);
  const inicial = leerFiltros({}, personal);
  const [acervo, opciones] = await Promise.all([
    estadisticasAcervo(f),
    opcionesFiltro(),
  ]);
  const unidad = f.contar === "ejemplares" ? "Ejemplares" : "Títulos";
  const altas = acervo.altas.slice(-MAX_COLUMNAS);
  // Al filtrar por un estado, los demás en cero dirían algo falso.
  const estados = f.estado
    ? acervo.estado
    : estadoEjemplar.enumValues
        .map((clave) => ({
          clave,
          total: acervo.estado.find((e) => e.clave === clave)?.total ?? 0,
        }))
        .sort((a, b) => b.total - a.total);
  const ve = (vista: Vista) => f.ver.includes(vista);

  // shortcut: sin datos hasta construir los informes de préstamos (RF-38)
  const prestamosPorMes: { mes: string; total: number }[] = [];
  const prestamosPorModalidad: Record<Modalidad, number> = {
    domicilio: 0,
    sala: 0,
    fotocopia: 0,
  };
  const masPrestados: { tituloId: string; titulo: string; total: number }[] =
    [];
  const devolucionesATiempo = 0;
  const total = prestamosPorMes.reduce((suma, m) => suma + m.total, 0);

  return (
    <>
      <Encabezado
        titulo="Estadísticas"
        descripcion="Circulación y estado actual del acervo."
      />
      <Seccion titulo="Préstamos">
        {total === 0 ? (
          <Vacio>
            Las estadísticas de préstamos todavía no están disponibles.
          </Vacio>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            <Grafica
              titulo="Préstamos por mes"
              nota={`${total} en el periodo.`}
            >
              <Columnas
                filas={prestamosPorMes.map(({ mes, total }) => ({
                  clave: mes,
                  etiqueta: mes,
                  total,
                }))}
              />
            </Grafica>
            <Grafica
              titulo="Títulos más prestados"
              nota="Número de préstamos por título."
            >
              <Barras
                filas={masPrestados.map(({ tituloId, titulo, total }) => ({
                  clave: tituloId,
                  etiqueta: titulo,
                  total,
                }))}
              />
            </Grafica>
            <Grafica
              titulo="Préstamos por modalidad"
              nota="Número de préstamos y parte del total."
            >
              <ul className="space-y-4">
                {modalidadPrestamo.enumValues.map((modalidad) => (
                  <Barra
                    key={modalidad}
                    etiqueta={MODALIDADES[modalidad]}
                    valor={prestamosPorModalidad[modalidad]}
                    max={Math.max(...Object.values(prestamosPorModalidad))}
                    nota={porcentaje(prestamosPorModalidad[modalidad] / total)}
                  />
                ))}
              </ul>
            </Grafica>
            <Grafica
              titulo="Devoluciones a tiempo"
              nota="Préstamos devueltos dentro del plazo."
            >
              <p className="text-3xl font-semibold">
                {porcentaje(devolucionesATiempo)}
              </p>
              <div
                aria-hidden="true"
                className="mt-3 h-2.5 rounded-full bg-primary/15"
              >
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${devolucionesATiempo * 100}%` }}
                />
              </div>
              <p className="mt-3 text-sm text-base-content/70">
                El {porcentaje(1 - devolucionesATiempo)} restante se devolvió
                con retraso.
              </p>
            </Grafica>
          </div>
        )}
      </Seccion>
      <Seccion titulo="Acervo">
        {/* key: al cambiar los filtros se vuelve a montar y los campos coinciden con la URL */}
        <Form
          key={JSON.stringify(f)}
          action="/admin/estadisticas"
          className="tarjeta space-y-2 p-4"
        >
          <div className="grid items-start gap-x-4 sm:grid-cols-2 xl:grid-cols-4">
            <Campo etiqueta="Contar">
              <Selector name="contar" defaultValue={f.contar}>
                <option value="titulos">Títulos</option>
                <option value="ejemplares">Ejemplares</option>
              </Selector>
            </Campo>
            <Campo etiqueta="Agrupar altas por">
              <Selector name="agrupar" defaultValue={f.agrupar}>
                <option value="anio">Año</option>
                <option value="mes">Mes</option>
              </Selector>
            </Campo>
            <Campo etiqueta="Capturado desde">
              <Entrada
                type="date"
                name="capturaDesde"
                defaultValue={f.capturaDesde}
              />
            </Campo>
            <Campo etiqueta="Capturado hasta">
              <Entrada
                type="date"
                name="capturaHasta"
                defaultValue={f.capturaHasta}
              />
            </Campo>
            <FiltroCategoria b={f} opciones={opciones} />
            <Campo etiqueta="Clasificación">
              <Entrada
                name="lcc"
                mono
                placeholder="QA76.73"
                defaultValue={f.lcc}
              />
            </Campo>
            <Campo etiqueta="Estado del ejemplar">
              <Selector name="estado" defaultValue={f.estado ?? ""}>
                <option value="">Todos</option>
                {estadoEjemplar.enumValues.map((estado) => (
                  <option key={estado} value={estado}>
                    {etiquetaEstado(estado)}
                  </option>
                ))}
              </Selector>
            </Campo>
          </div>
          <Grupo etiqueta="Mostrar">
            <div className="flex flex-wrap gap-x-5">
              {inicial.ver.map((vista) => (
                <Opcion
                  key={vista}
                  tipo="checkbox"
                  etiqueta={VISTAS[vista]}
                  name="ver"
                  value={vista}
                  defaultChecked={ve(vista)}
                />
              ))}
            </div>
          </Grupo>
          <div className="flex flex-wrap items-center justify-end gap-3">
            {JSON.stringify(f) !== JSON.stringify(inicial) && (
              <Boton href="/admin/estadisticas" variante="texto">
                Limpiar
              </Boton>
            )}
            <Boton type="submit">Aplicar</Boton>
          </div>
        </Form>

        <Fundido clave={JSON.stringify(f)}>
          <ul className="my-4 grid gap-4 sm:grid-cols-3">
            {(
              [
                ["Títulos", acervo.titulos],
                ["Ejemplares", acervo.ejemplares],
                ["Títulos sin ejemplares vigentes", acervo.sinEjemplares],
              ] as const
            ).map(([etiqueta, valor]) => (
              <li key={etiqueta}>
                <Cifra etiqueta={etiqueta} valor={numero(valor)} />
              </li>
            ))}
          </ul>

          <div className="grid gap-4 lg:grid-cols-2">
            {ve("altas") && (
              <Grafica
                ancha
                titulo={`Altas por ${f.agrupar === "mes" ? "mes" : "año"}`}
                nota={`${unidad} por fecha de captura.${
                  acervo.altas.length > altas.length
                    ? ` Se muestran los ${MAX_COLUMNAS} ${f.agrupar === "mes" ? "meses" : "años"} más recientes; elige fechas para ver otros.`
                    : ""
                }`}
              >
                <Columnas
                  filas={altas.map(({ clave, total }) => ({
                    clave,
                    etiqueta:
                      f.agrupar === "mes"
                        ? `${MESES[clave % 12]} ${Math.floor(clave / 12)}`
                        : clave,
                    total,
                  }))}
                />
              </Grafica>
            )}
            {ve("categoria") && (
              <Grafica titulo="Por categoría" nota={`${unidad} por categoría.`}>
                <Barras
                  filas={acervo.categoria.map(({ clave, total }) => ({
                    clave,
                    etiqueta: opciones.categorias.find((c) => c.id === clave)
                      ?.nombre,
                    total,
                  }))}
                />
              </Grafica>
            )}
            {ve("temas") && (
              <Grafica
                titulo="Temas más frecuentes"
                nota={`${unidad} por encabezamiento de materia; los diez primeros.`}
              >
                <Barras
                  filas={acervo.temas.map(({ clave, total }) => ({
                    clave,
                    etiqueta: clave,
                    total,
                  }))}
                />
              </Grafica>
            )}
            {ve("clase") && (
              <Grafica
                ancha
                titulo="Por clasificación"
                nota={`${unidad} por clase principal de LCC.`}
              >
                <Barras
                  dosColumnas
                  filas={acervo.clase.map(({ clave, total }) => ({
                    clave: clave ?? "",
                    etiqueta: clave
                      ? `${clave} · ${CLASES[clave]}`
                      : "Sin clase reconocible",
                    total,
                  }))}
                />
              </Grafica>
            )}
            {ve("decada") && (
              <Grafica
                ancha
                titulo="Por década de publicación"
                nota={`${unidad} por año de publicación.${
                  acervo.sinDecada > 0
                    ? ` Sin año: ${numero(acervo.sinDecada)}.`
                    : ""
                }`}
              >
                <Columnas
                  filas={acervo.decada.map(({ clave, total }) => ({
                    clave,
                    etiqueta: clave * 10,
                    total,
                  }))}
                />
              </Grafica>
            )}
            {ve("estado") && (
              <Grafica
                titulo="Ejemplares por estado"
                nota="Incluye los ejemplares dados de baja."
              >
                <Barras
                  filas={estados.map(({ clave, total }) => ({
                    clave,
                    etiqueta: <InsigniaEstado estado={clave} />,
                    total,
                  }))}
                />
              </Grafica>
            )}
            {ve("bajas") && (
              <Grafica
                titulo="Motivos de baja"
                nota="Ejemplares dados de baja; las fechas del filtro se comparan con la fecha de baja. Los diez primeros."
              >
                <Barras
                  filas={acervo.bajas.map(({ clave, total }) => ({
                    clave,
                    etiqueta: clave,
                    total,
                  }))}
                />
              </Grafica>
            )}
          </div>
        </Fundido>
      </Seccion>
    </>
  );
}
