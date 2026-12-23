"use client";

import { useRef, useState } from "react";
import { CampoFicha } from "@/components/campo-ficha";
import { EntradaNumero, escribirNumero } from "@/components/entrada-numero";
import { EtiquetaLomo } from "@/components/etiqueta-lomo";
import {
  BotonEnviar,
  CampoAccion,
  ErrorCampo,
  FormularioAccion,
  useEstadoFormulario,
} from "@/components/formulario-accion";
import { OpcionesCatalogo } from "@/components/opciones-catalogo";
import { PestanasFormulario } from "@/components/pestanas-formulario";
import { ConPlancha, RevisionUtm } from "@/components/plancha-etiquetas";
import { Boton } from "@/components/ui/boton";
import {
  AreaTexto,
  Campo,
  Entrada,
  Obligatorio,
  Selector,
} from "@/components/ui/campo";
import { EntradaRestringida } from "@/components/ui/entrada-restringida";
import { Tarjeta } from "@/components/ui/tarjeta";
import {
  CATEGORIA_TESIS,
  cita,
  DATOS_ANEXOS,
  type DatoAnexo,
  filasEjemplares,
  MAX_EJEMPLARES,
  TIPOS,
  TIPOS_AUTOR,
} from "@/lib/biblioteca";
import type { obtenerTitulo, opcionesCatalogo } from "@/lib/catalogo";
import type { Disponibles } from "@/lib/numeracion";
import type { LibroEncontrado } from "@/lib/open-library";
import { type Puesto, rellenar } from "@/lib/rellenar";
import { actualizarTitulo, crearTitulo } from "../acciones";
import { BuscadorIsbn } from "./buscador-isbn";

type Inicial = Omit<
  NonNullable<Awaited<ReturnType<typeof obtenerTitulo>>>,
  "ejemplares"
>;
type Listas = Awaited<ReturnType<typeof opcionesCatalogo>>;

const NAME_GRUPO: Record<string, string> = {
  isbns: "isbn",
  materias: "materia",
  ejemplares: "numeroUtm",
};

/** «la copia 2»; con un solo ejemplar no hace falta nombrarlo. */
function nombreEjemplar({
  volumen,
  copia,
}: {
  volumen: string;
  copia: string;
}) {
  if (volumen && copia)
    return {
      largo: `el tomo ${volumen}, copia ${copia}`,
      corto: `t${volumen} c${copia}`,
    };
  if (volumen) return { largo: `el tomo ${volumen}`, corto: `tomo ${volumen}` };
  if (copia) return { largo: `la copia ${copia}`, corto: `copia ${copia}` };
  return { largo: "", corto: "puesta" };
}

/** Filas repetibles con clave estable: quitar una no altera los campos de las demás. */
function useFilas<T>(inicial: T[]) {
  const siguiente = useRef(inicial.length);
  const [filas, setFilas] = useState(() =>
    inicial.map((valor, key) => ({ key, valor })),
  );
  return {
    filas,
    agregar: (valor: T) =>
      setFilas((f) => [...f, { key: siguiente.current++, valor }]),
    quitar: (key: number) => setFilas((f) => f.filter((x) => x.key !== key)),
  };
}

function Quitar({ grupo, onClick }: { grupo: string; onClick: () => void }) {
  const { corregir } = useEstadoFormulario();
  return (
    <Boton
      variante="texto"
      color="error"
      tamano="xs"
      className="mt-12"
      onClick={() => {
        // Los errores van por posición: al quitar una fila pasarían a la siguiente.
        corregir(grupo);
        onClick();
      }}
    >
      Quitar
    </Boton>
  );
}

function Cantidad({
  etiqueta,
  min,
  valor,
  alCambiar,
}: {
  etiqueta: string;
  min: number;
  valor: number;
  alCambiar: (n: number) => void;
}) {
  return (
    // nombre: al cambiar las filas se quitan sus errores, que van por posición.
    <Campo etiqueta={etiqueta} nombre="ejemplares" obligatorio>
      <EntradaRestringida
        admite="digitos"
        type="number"
        required
        min={min}
        max={MAX_EJEMPLARES}
        defaultValue={valor}
        onChange={(e) => {
          const n = e.target.valueAsNumber;
          if (Number.isInteger(n) && n >= min && n <= MAX_EJEMPLARES)
            alCambiar(n);
        }}
      />
    </Campo>
  );
}

export function FormularioTitulo({
  inicial,
  opciones,
  nuevo,
  fechaCaptura,
  volver,
  obligatorios,
  numeros,
}: {
  inicial?: Inicial;
  opciones: Listas;
  nuevo: boolean;
  /** Ya con formato: el servidor y el navegador no siempre escriben igual la hora. */
  fechaCaptura: string;
  /** Búsqueda de la que se vino, para regresar a ella. */
  volver: string;
  /** Campos que exige la configuración; siempre trae título y categoría. */
  obligatorios: string[];
  /** Solo en el alta: después la ficha no cambia y los ejemplares se agregan aparte. */
  numeros?: { fichas: Disponibles; utms: Disponibles };
}) {
  const t = inicial;
  const [categoriaId, setCategoriaId] = useState(t?.categoriaId ?? "");
  const categoria = opciones.categorias.find((c) => c.id === categoriaId);
  const esTesis = categoria?.nombre === CATEGORIA_TESIS;
  // Lo del resumen, tal como se va escribiendo.
  const [resumen, setResumen] = useState({
    titulo: t?.titulo ?? "",
    autorPrincipal: t?.autorPrincipal ?? "",
    editorial: t?.editorial ?? "",
    fechaPublicacion: t?.fechaPublicacion ?? "",
    clasificacionLcc: t?.clasificacionLcc ?? "",
  });
  const isbns = useFilas(t?.isbns ?? []);
  const materias = useFilas(t?.materias ?? []);
  // Fija la versión que se abrió: si la página se refresca, lo escrito sigue partiendo de esta.
  const [version] = useState(t?.actualizadoEn.toISOString());
  const [libros, setLibros] = useState(1);
  const [copias, setCopias] = useState(1);
  // Lo escrito en cada fila, por si vuelve: al cambiar «3» por «12» se pasa por «1», que quita filas ya capturadas.
  const escrito = useRef<Record<string, Record<string, string>>>({});
  const filas = filasEjemplares(libros, copias).map((fila, i) => ({
    ...fila,
    // Clave por posición de tomo y copia: al cambiar los números, cada fila conserva lo escrito.
    clave: `${Math.floor(i / copias)}-${i % copias}`,
  }));

  const contenedor = useRef<HTMLDivElement>(null);
  const puesto = useRef<Puesto>(undefined);
  function ponerLibro(libro: LibroEncontrado) {
    const buscar = (name: string) => [
      ...(contenedor.current?.querySelectorAll<HTMLInputElement>(
        `[name="${name}"]`,
      ) ?? []),
    ];
    const nombres = Object.keys({ ...puesto.current?.campos, ...libro.campos });
    const renglones = buscar("isbn");
    const r = rellenar(
      {
        campos: Object.fromEntries(
          nombres.map((n) => [n, buscar(n)[0]?.value ?? ""]),
        ),
        isbns: renglones.map((c) => c.value),
      },
      puesto.current,
      libro,
    );
    puesto.current = r.puesto;
    const escribir = (campo: HTMLInputElement | undefined, valor: string) => {
      if (campo && campo.value !== valor) escribirNumero(campo, valor);
    };
    for (const [n, valor] of Object.entries(r.campos))
      escribir(buscar(n)[0], valor);
    for (const [i, isbn] of r.isbns.entries())
      if (i < renglones.length) escribir(renglones[i], isbn);
      else isbns.agregar({ isbn, nota: "" });
  }

  // Los grupos se exigen por el `name` de sus filas; los ejemplares solo se capturan aquí en el alta.
  const exigidos = obligatorios
    .filter((c) => nuevo || c !== "ejemplares")
    .map((c) => NAME_GRUPO[c] ?? c);

  const secciones = [
    {
      etiqueta: "Ficha",
      contenido: (
        <div className="grid gap-x-4 sm:grid-cols-2">
          {numeros && (
            <div className="sm:col-span-2">
              <CampoFicha disponibles={numeros.fichas} />
            </div>
          )}
          <div className="sm:col-span-2">
            <CampoAccion nombre="titulo" etiqueta="Título">
              <Entrada name="titulo" required defaultValue={t?.titulo} />
            </CampoAccion>
          </div>
          <div className="sm:col-span-2">
            <CampoAccion
              nombre="mencionResponsabilidad"
              etiqueta="Mención de responsabilidad"
            >
              <Entrada
                name="mencionResponsabilidad"
                defaultValue={t?.mencionResponsabilidad ?? ""}
              />
            </CampoAccion>
          </div>
          <CampoAccion nombre="autorPrincipal" etiqueta="Autor principal">
            <Entrada
              name="autorPrincipal"
              defaultValue={t?.autorPrincipal ?? ""}
            />
          </CampoAccion>
          <CampoAccion nombre="tipoAutor" etiqueta="Tipo de autor">
            <Selector name="tipoAutor" defaultValue={t?.tipoAutor ?? ""}>
              <option value="">—</option>
              {Object.entries(TIPOS_AUTOR).map(([valor, etiqueta]) => (
                <option key={valor} value={valor}>
                  {etiqueta}
                </option>
              ))}
            </Selector>
          </CampoAccion>
          <CampoAccion
            nombre="categoriaId"
            etiqueta="Categoría"
            ayuda={
              t?.esTesis && !esTesis && (t.carrera || t.notasTesis)
                ? "Al guardar se borrarán la carrera y las notas de tesis."
                : undefined
            }
          >
            <Selector
              name="categoriaId"
              required
              value={categoriaId}
              onChange={(e) => setCategoriaId(e.target.value)}
            >
              <OpcionesCatalogo
                actual={t?.categoriaId}
                lista={opciones.categorias.map((c) => ({
                  codigo: c.id,
                  etiqueta: c.nombre,
                  activo: c.activa,
                }))}
              />
            </Selector>
          </CampoAccion>
          <CampoAccion nombre="tipo" etiqueta="Tipo de material">
            <Selector name="tipo" defaultValue={t?.tipo ?? ""}>
              <option value="">—</option>
              {Object.entries(TIPOS).map(([valor, etiqueta]) => (
                <option key={valor} value={valor}>
                  {etiqueta}
                </option>
              ))}
            </Selector>
          </CampoAccion>
          {esTesis && (
            <div className="my-2 grid gap-x-4 rounded-box border border-base-300 border-l-4 border-l-secondary bg-base-200 px-4 py-2 sm:col-span-2 sm:grid-cols-2">
              <CampoAccion nombre="carrera" etiqueta="Carrera">
                <Selector name="carrera" defaultValue={t?.carrera ?? ""}>
                  <OpcionesCatalogo
                    lista={opciones.carreras}
                    actual={t?.carrera}
                  />
                </Selector>
              </CampoAccion>
              <div className="sm:col-span-2">
                <CampoAccion nombre="notasTesis" etiqueta="Notas de tesis">
                  <AreaTexto
                    name="notasTesis"
                    rows={3}
                    defaultValue={t?.notasTesis ?? ""}
                  />
                </CampoAccion>
              </div>
            </div>
          )}
          <CampoAccion nombre="clasificacionLcc" etiqueta="Clasificación LCC">
            <Entrada
              mono
              name="clasificacionLcc"
              defaultValue={t?.clasificacionLcc ?? ""}
            />
          </CampoAccion>
        </div>
      ),
    },
    {
      etiqueta: "Publicación",
      contenido: (
        <div className="grid gap-x-4 sm:grid-cols-2">
          <CampoAccion nombre="edicion" etiqueta="Edición">
            <Entrada name="edicion" defaultValue={t?.edicion ?? ""} />
          </CampoAccion>
          <CampoAccion nombre="editorial" etiqueta="Editorial">
            <Entrada name="editorial" defaultValue={t?.editorial ?? ""} />
          </CampoAccion>
          <CampoAccion
            nombre="lugarPublicacion"
            etiqueta="Lugar de publicación"
          >
            <EntradaRestringida
              admite="sinDigitos"
              name="lugarPublicacion"
              defaultValue={t?.lugarPublicacion ?? ""}
            />
          </CampoAccion>
          <CampoAccion nombre="paisPublicacion" etiqueta="País">
            <Selector
              name="paisPublicacion"
              defaultValue={t?.paisPublicacion ?? ""}
            >
              <OpcionesCatalogo
                lista={opciones.paises}
                actual={t?.paisPublicacion}
              />
            </Selector>
          </CampoAccion>
          <CampoAccion nombre="idioma" etiqueta="Idioma">
            <Selector name="idioma" defaultValue={t?.idioma ?? ""}>
              <OpcionesCatalogo lista={opciones.idiomas} actual={t?.idioma} />
            </Selector>
          </CampoAccion>
          <CampoAccion
            nombre="fechaPublicacion"
            etiqueta="Fecha de publicación"
            ayuda="Año de 4 dígitos, «c1991» o «s.f.»"
          >
            <EntradaRestringida
              admite="anio"
              name="fechaPublicacion"
              defaultValue={t?.fechaPublicacion ?? ""}
            />
          </CampoAccion>
          <div className="sm:col-span-2">
            <CampoAccion nombre="pieImprenta" etiqueta="Pie de imprenta">
              <Entrada name="pieImprenta" defaultValue={t?.pieImprenta ?? ""} />
            </CampoAccion>
          </div>
          <CampoAccion nombre="descripcionFisica" etiqueta="Descripción física">
            <Entrada
              name="descripcionFisica"
              defaultValue={t?.descripcionFisica ?? ""}
            />
          </CampoAccion>
          <CampoAccion nombre="coleccionSerie" etiqueta="Colección o serie">
            <Entrada
              name="coleccionSerie"
              defaultValue={t?.coleccionSerie ?? ""}
            />
          </CampoAccion>
        </div>
      ),
    },
    {
      etiqueta: "ISBN y temas",
      grupos: ["isbn", "materia"],
      contenido: (
        <>
          <h3 className="mb-2 font-semibold">
            ISBN {obligatorios.includes("isbns") && <Obligatorio />}
          </h3>
          <ErrorCampo nombre="isbns" />
          {isbns.filas.map(({ key, valor }, i) => (
            <div key={key} className="flex flex-wrap items-start gap-x-4">
              <div className="min-w-48 flex-1">
                <CampoAccion nombre={`isbns.${i}.isbn`} etiqueta="ISBN">
                  <EntradaRestringida
                    admite="isbn"
                    mono
                    name="isbn"
                    defaultValue={valor.isbn}
                  />
                </CampoAccion>
              </div>
              <div className="min-w-48 flex-1">
                <CampoAccion nombre={`isbns.${i}.nota`} etiqueta="Nota">
                  <Entrada name="isbnNota" defaultValue={valor.nota ?? ""} />
                </CampoAccion>
              </div>
              <Quitar grupo="isbns" onClick={() => isbns.quitar(key)} />
            </div>
          ))}
          <div>
            <Boton
              variante="contorno"
              tamano="sm"
              className="mt-2"
              onClick={() => isbns.agregar({ isbn: "", nota: "" })}
            >
              Agregar ISBN
            </Boton>
          </div>
          <h3 className="mt-6 mb-2 font-semibold">
            Temas {obligatorios.includes("materias") && <Obligatorio />}
          </h3>
          <ErrorCampo nombre="materias" />
          {materias.filas.map(({ key, valor }, i) => (
            <div key={key} className="flex flex-wrap items-start gap-x-4">
              <div className="min-w-48 flex-1">
                <CampoAccion
                  nombre={`materias.${i}`}
                  etiqueta="Encabezamiento de materia (tema)"
                >
                  <Entrada name="materia" defaultValue={valor} />
                </CampoAccion>
              </div>
              <Quitar grupo="materias" onClick={() => materias.quitar(key)} />
            </div>
          ))}
          <Boton
            variante="contorno"
            tamano="sm"
            className="mt-2"
            onClick={() => materias.agregar("")}
          >
            Agregar tema
          </Boton>
        </>
      ),
    },
    {
      etiqueta: "Datos anexos",
      contenido: (
        <>
          <p className="text-sm text-base-content/70">
            Si son varias personas, sepáralas con punto y coma.
          </p>
          <div className="grid gap-x-4 sm:grid-cols-2">
            {Object.entries(DATOS_ANEXOS).map(([campo, etiqueta]) => (
              <CampoAccion key={campo} nombre={campo} etiqueta={etiqueta}>
                <Entrada
                  name={campo}
                  defaultValue={t?.[campo as DatoAnexo] ?? ""}
                />
              </CampoAccion>
            ))}
          </div>
        </>
      ),
    },
    {
      etiqueta: "Notas",
      contenido: (
        <div className="grid gap-x-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <CampoAccion nombre="notasGenerales" etiqueta="Notas generales">
              <AreaTexto
                name="notasGenerales"
                rows={3}
                defaultValue={t?.notasGenerales ?? ""}
              />
            </CampoAccion>
          </div>
          <div className="sm:col-span-2">
            <CampoAccion nombre="notasContenido" etiqueta="Notas de contenido">
              <AreaTexto
                name="notasContenido"
                rows={3}
                defaultValue={t?.notasContenido ?? ""}
              />
            </CampoAccion>
          </div>
          <div className="sm:col-span-2">
            <CampoAccion nombre="contenido" etiqueta="Contenido (índice)">
              <AreaTexto
                name="contenido"
                rows={4}
                defaultValue={t?.contenido ?? ""}
              />
            </CampoAccion>
          </div>
        </div>
      ),
    },
    ...(numeros
      ? [
          {
            etiqueta: "Ejemplares",
            grupos: ["numeroUtm"],
            contenido: (
              <>
                <ErrorCampo nombre="ejemplares" />
                <div className="grid gap-x-4 sm:grid-cols-2">
                  <Cantidad
                    etiqueta="Número de libros (tomos)"
                    min={0}
                    valor={libros}
                    alCambiar={setLibros}
                  />
                  <Cantidad
                    etiqueta="Copias de cada uno"
                    min={1}
                    valor={copias}
                    alCambiar={setCopias}
                  />
                </div>
                <p className="text-sm text-base-content/70">
                  Una fila por ejemplar, hasta {MAX_EJEMPLARES}. Puedes corregir
                  el tomo y la copia de cada una.
                </p>
                <ConPlancha
                  disponibles={numeros.utms}
                  nombres={filas.map(nombreEjemplar)}
                >
                  {filas.map(({ volumen, copia, clave }, i) => {
                    const previo = escrito.current[clave];
                    return (
                      <div
                        key={clave}
                        className="flex flex-wrap items-start gap-x-4"
                        onChange={(e) => {
                          const { name, value } = e.target as HTMLInputElement;
                          escrito.current[clave] = {
                            ...escrito.current[clave],
                            [name]: value,
                          };
                        }}
                      >
                        <div className="min-w-40 flex-1">
                          <CampoAccion
                            nombre={`ejemplares.${i}.numeroUtm`}
                            etiqueta="Número UTM"
                            obligatorio
                          >
                            <EntradaNumero
                              required
                              name="numeroUtm"
                              aria-label="Número UTM"
                              defaultValue={previo?.numeroUtm}
                            />
                            <RevisionUtm
                              nombre={`ejemplares.${i}.numeroUtm`}
                              fila={i}
                            />
                          </CampoAccion>
                        </div>
                        <div className="min-w-32 flex-1">
                          <CampoAccion
                            nombre={`ejemplares.${i}.volumen`}
                            etiqueta="Tomo o volumen"
                          >
                            {/* key: un campo ya montado con valor ignora el cambio de defaultValue */}
                            <EntradaRestringida
                              key={volumen}
                              admite="digitos"
                              name="volumen"
                              pattern="[0-9]{1,4}"
                              title="Solo dígitos, 4 como máximo"
                              defaultValue={previo?.volumen ?? volumen}
                            />
                          </CampoAccion>
                        </div>
                        <div className="min-w-32 flex-1">
                          <CampoAccion
                            nombre={`ejemplares.${i}.copia`}
                            etiqueta="Copia"
                          >
                            <EntradaRestringida
                              key={copia}
                              admite="digitos"
                              name="copia"
                              pattern="[0-9]{1,4}"
                              title="Solo dígitos, 4 como máximo"
                              defaultValue={previo?.copia ?? copia}
                            />
                          </CampoAccion>
                        </div>
                        <div className="min-w-40 flex-1">
                          <CampoAccion
                            nombre={`ejemplares.${i}.obtencion`}
                            etiqueta="Obtención"
                          >
                            <Selector
                              name="obtencion"
                              defaultValue={previo?.obtencion}
                            >
                              <OpcionesCatalogo lista={opciones.obtenciones} />
                            </Selector>
                          </CampoAccion>
                        </div>
                      </div>
                    );
                  })}
                </ConPlancha>
              </>
            ),
          },
        ]
      : []),
  ];

  const formulario = (
    <FormularioAccion
      accion={nuevo ? crearTitulo : actualizarTitulo}
      avisarSinGuardar
      obligatorios={exigidos}
      // scroll-mt: al ir a un campo con error, que no quede debajo de la barra fija con la ficha y los UTM.
      className="**:scroll-mt-40"
    >
      {t && (
        <>
          <input type="hidden" name="id" value={t.id} />
          <input type="hidden" name="version" value={version} />
          <input type="hidden" name="volver" value={volver} />
        </>
      )}
      <div
        ref={contenedor}
        className="space-y-6"
        onInput={(e) => {
          const { name, value } = e.target as HTMLInputElement;
          if (name in resumen) setResumen((r) => ({ ...r, [name]: value }));
        }}
      >
        <Tarjeta className="flex gap-4 p-4">
          <EtiquetaLomo
            titulo={t?.id}
            signatura={resumen.clasificacionLcc.trim() || "—"}
          />
          <div className="min-w-0 flex-1 wrap-anywhere">
            <p className="text-lg font-semibold leading-snug">
              {resumen.titulo.trim() || "Título sin capturar"}
            </p>
            <p className="text-sm text-base-content/70">{cita(resumen)}</p>
            <p className="mt-2 flex flex-wrap gap-x-4 text-sm text-base-content/70">
              <span>{categoria?.nombre ?? "Sin categoría"}</span>
              <span>Fecha de captura: {fechaCaptura} (automática)</span>
            </p>
          </div>
        </Tarjeta>
        <PestanasFormulario etiqueta="Datos del título" secciones={secciones}>
          <Boton href={volver} variante="texto">
            Cancelar
          </Boton>
          <BotonEnviar>
            {nuevo ? "Registrar título" : "Guardar cambios"}
          </BotonEnviar>
        </PestanasFormulario>
      </div>
    </FormularioAccion>
  );
  return nuevo ? (
    <div className="space-y-6">
      <BuscadorIsbn alRellenar={ponerLibro} />
      {formulario}
    </div>
  ) : (
    formulario
  );
}
