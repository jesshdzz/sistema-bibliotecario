import Form from "next/form";
import { FiltroCategoria } from "@/components/filtros-catalogo";
import { Boton } from "@/components/ui/boton";
import { Campo, Entrada, Grupo, Opcion, Selector } from "@/components/ui/campo";
import {
  etiquetaEstado,
  InsigniaEstado,
} from "@/components/ui/insignia-estado";
import { Fundido } from "@/components/ui/movimiento";
import { Cifra } from "@/components/ui/tarjeta";
import { estadoEjemplar } from "@/db/schema";
import { opcionesFiltro } from "@/lib/busqueda";
import {
  estadisticasAcervo,
  leerFiltros,
  VISTAS,
  type Vista,
} from "@/lib/estadisticas";
import { Barras, Columnas, Grafica, numero, Serie } from "./graficas";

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

export async function Acervo({
  sp,
  personal,
}: {
  sp: Record<string, string | string[] | undefined>;
  personal: boolean;
}) {
  const f = leerFiltros(sp, personal);
  const inicial = leerFiltros({}, personal);
  const [acervo, opciones] = await Promise.all([
    estadisticasAcervo(f),
    opcionesFiltro(),
  ]);
  const unidad = f.contar === "ejemplares" ? "Ejemplares" : "Títulos";
  const estados = f.estado
    ? acervo.estado
    : estadoEjemplar.enumValues
        .map((clave) => ({
          clave,
          total: acervo.estado.find((e) => e.clave === clave)?.total ?? 0,
        }))
        .sort((a, b) => b.total - a.total);
  const ve = (vista: Vista) => f.ver.includes(vista);

  return (
    <div>
      <h2 className="sr-only">Acervo</h2>
      <Form
        key={JSON.stringify(f)}
        action="/admin/estadisticas"
        className="tarjeta space-y-2 p-4"
      >
        <input type="hidden" name="seccion" value="acervo" />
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
            <Boton href="/admin/estadisticas?seccion=acervo" variante="texto">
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
            <Serie
              titulo="Altas"
              nota={`${unidad} por fecha de captura.`}
              agrupar={f.agrupar}
              filas={acervo.altas}
            />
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
    </div>
  );
}
