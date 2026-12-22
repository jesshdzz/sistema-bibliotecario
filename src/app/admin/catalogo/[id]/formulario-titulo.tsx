"use client";

import { useRef, useState } from "react";
import { EtiquetaLomo } from "@/components/etiqueta-lomo";
import {
  BotonEnviar,
  CampoAccion,
  ErrorCampo,
  FormularioAccion,
} from "@/components/formulario-accion";
import { OpcionesCatalogo } from "@/components/opciones-catalogo";
import { Boton } from "@/components/ui/boton";
import {
  AreaTexto,
  Campo,
  Entrada,
  Opcion,
  Selector,
} from "@/components/ui/campo";
import {
  DATOS_ANEXOS,
  type DatoAnexo,
  filasEjemplares,
  MAX_EJEMPLARES,
  TIPOS,
  TIPOS_AUTOR,
} from "@/lib/biblioteca";
import type { obtenerTitulo, opcionesCatalogo } from "@/lib/catalogo";
import { actualizarTitulo, crearTitulo } from "../acciones";

type Inicial = Omit<
  NonNullable<Awaited<ReturnType<typeof obtenerTitulo>>>,
  "ejemplares"
>;
type Listas = Awaited<ReturnType<typeof opcionesCatalogo>>;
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

const Quitar = ({ onClick }: { onClick: () => void }) => (
  <Boton
    variante="texto"
    color="error"
    tamano="xs"
    className="mt-8"
    onClick={onClick}
  >
    Quitar
  </Boton>
);

/**
 * Subir el número agrega filas al momento. Bajarlo quita las últimas, así que espera a salir del campo o a Enter:
 * al escribir «12» sobre «3», el «1» intermedio borraría filas ya capturadas.
 */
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
  const aplicar = (n: number) => {
    if (Number.isInteger(n) && n >= min && n <= MAX_EJEMPLARES) alCambiar(n);
  };
  return (
    <Campo etiqueta={etiqueta}>
      <Entrada
        type="number"
        required
        min={min}
        max={MAX_EJEMPLARES}
        defaultValue={valor}
        onChange={(e) => {
          if (e.target.valueAsNumber > valor) aplicar(e.target.valueAsNumber);
        }}
        onBlur={(e) => aplicar(e.target.valueAsNumber)}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          aplicar(e.currentTarget.valueAsNumber);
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
}: {
  inicial?: Inicial;
  opciones: Listas;
  nuevo: boolean;
  /** Ya con formato: el servidor y el navegador no siempre escriben igual la hora. */
  fechaCaptura: string;
  /** Búsqueda de la que se vino, para regresar a ella. */
  volver: string;
}) {
  const t = inicial;
  const [esTesis, setEsTesis] = useState(t?.esTesis ?? false);
  const [categoriaId, setCategoriaId] = useState(t?.categoriaId ?? "");
  const isbns = useFilas(t?.isbns ?? []);
  const materias = useFilas(t?.materias ?? []);
  // Fija la versión que se abrió: si la página se refresca, lo escrito sigue partiendo de esta.
  const [version] = useState(t?.actualizadoEn.toISOString());
  const [libros, setLibros] = useState(1);
  const [copias, setCopias] = useState(1);

  // Vacía si el título ya era tesis: al desmarcarla hay que elegir otra categoría.
  const categoriaPrevia = useRef("");
  const alMarcarTesis = (marcada: boolean) => {
    setEsTesis(marcada);
    const tesis = opciones.categorias.find((c) => c.nombre === "Tesis");
    if (marcada && tesis?.activa) {
      if (categoriaId !== tesis.id) categoriaPrevia.current = categoriaId;
      setCategoriaId(tesis.id);
    } else if (!marcada && categoriaId === tesis?.id)
      setCategoriaId(categoriaPrevia.current);
  };

  return (
    <FormularioAccion
      accion={nuevo ? crearTitulo : actualizarTitulo}
      avisarSinGuardar
      // scroll-mt: al ir a un campo con error, que no quede debajo de la barra fija con la ficha y los UTM.
      className="tarjeta p-6 **:scroll-mt-40"
    >
      {t && (
        <>
          <input type="hidden" name="id" value={t.id} />
          <input type="hidden" name="version" value={version} />
          <input type="hidden" name="volver" value={volver} />
        </>
      )}
      {/* La fila va dentro: los mensajes de FormularioAccion quedan debajo, a todo el ancho */}
      <div className="flex flex-col gap-x-6 gap-y-4 sm:flex-row">
        {t?.clasificacionLcc && <EtiquetaLomo signatura={t.clasificacionLcc} />}
        <div className="min-w-0 flex-1">
          <h3 className="text-lg font-semibold">Ficha</h3>
          <div className="grid gap-x-4 sm:grid-cols-2">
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
            <CampoAccion nombre="categoriaId" etiqueta="Categoría">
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
            <CampoAccion nombre="clasificacionLcc" etiqueta="Clasificación LCC">
              <Entrada
                mono
                name="clasificacionLcc"
                defaultValue={t?.clasificacionLcc ?? ""}
              />
            </CampoAccion>
            <Campo
              etiqueta="Fecha de captura"
              ayuda={
                nuevo
                  ? "Automática: se toma la hora exacta al registrar."
                  : "Automática: no se puede modificar."
              }
            >
              <span className="text-base">{fechaCaptura}</span>
            </Campo>
          </div>

          <h3 className="mt-6 text-lg font-semibold">Publicación</h3>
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
              <Entrada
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
              <Entrada
                name="fechaPublicacion"
                defaultValue={t?.fechaPublicacion ?? ""}
              />
            </CampoAccion>
            <div className="sm:col-span-2">
              <CampoAccion nombre="pieImprenta" etiqueta="Pie de imprenta">
                <Entrada
                  name="pieImprenta"
                  defaultValue={t?.pieImprenta ?? ""}
                />
              </CampoAccion>
            </div>
            <CampoAccion
              nombre="descripcionFisica"
              etiqueta="Descripción física"
            >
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

          <h3 className="mt-6 text-lg font-semibold">Datos anexos</h3>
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

          <h3 className="mt-6 text-lg font-semibold">Notas</h3>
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
              <CampoAccion
                nombre="notasContenido"
                etiqueta="Notas de contenido"
              >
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
            <div className="sm:col-span-2">
              <Opcion
                tipo="checkbox"
                etiqueta="Es tesis"
                name="esTesis"
                checked={esTesis}
                onChange={(e) => alMarcarTesis(e.target.checked)}
              />
            </div>
            {esTesis && (
              <>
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
              </>
            )}
          </div>

          <h3 className="mt-6 text-lg font-semibold">ISBN y temas</h3>
          <ErrorCampo nombre="isbns" />
          {isbns.filas.map(({ key, valor }, i) => (
            <div key={key} className="flex flex-wrap items-start gap-x-4">
              <div className="min-w-48 flex-1">
                <CampoAccion nombre={`isbns.${i}.isbn`} etiqueta="ISBN">
                  <Entrada mono name="isbn" defaultValue={valor.isbn} />
                </CampoAccion>
              </div>
              <div className="min-w-48 flex-1">
                <CampoAccion nombre={`isbns.${i}.nota`} etiqueta="Nota">
                  <Entrada name="isbnNota" defaultValue={valor.nota ?? ""} />
                </CampoAccion>
              </div>
              <Quitar onClick={() => isbns.quitar(key)} />
            </div>
          ))}
          <div className="mb-4">
            <Boton
              variante="contorno"
              tamano="sm"
              onClick={() => isbns.agregar({ isbn: "", nota: "" })}
            >
              Agregar ISBN
            </Boton>
          </div>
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
              <Quitar onClick={() => materias.quitar(key)} />
            </div>
          ))}
          <Boton
            variante="contorno"
            tamano="sm"
            onClick={() => materias.agregar("")}
          >
            Agregar tema
          </Boton>

          {nuevo && (
            <>
              <h3 className="mt-6 text-lg font-semibold">Ejemplares</h3>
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
              {filasEjemplares(libros, copias).map(({ volumen, copia }, i) => (
                // Clave por posición de tomo y copia: al cambiar los números, cada fila conserva lo escrito.
                <div
                  key={`${Math.floor(i / copias)}-${i % copias}`}
                  className="flex flex-wrap items-start gap-x-4"
                >
                  <div className="min-w-40 flex-1">
                    <CampoAccion
                      nombre={`ejemplares.${i}.numeroUtm`}
                      etiqueta="Número UTM"
                    >
                      <Entrada mono required name="numeroUtm" />
                    </CampoAccion>
                  </div>
                  <div className="min-w-32 flex-1">
                    <CampoAccion
                      nombre={`ejemplares.${i}.volumen`}
                      etiqueta="Tomo o volumen"
                    >
                      {/* key: un campo ya montado con valor ignora el cambio de defaultValue */}
                      <Entrada
                        key={volumen}
                        name="volumen"
                        defaultValue={volumen}
                      />
                    </CampoAccion>
                  </div>
                  <div className="min-w-32 flex-1">
                    <CampoAccion
                      nombre={`ejemplares.${i}.copia`}
                      etiqueta="Copia"
                    >
                      <Entrada key={copia} name="copia" defaultValue={copia} />
                    </CampoAccion>
                  </div>
                  <div className="min-w-40 flex-1">
                    <CampoAccion
                      nombre={`ejemplares.${i}.obtencion`}
                      etiqueta="Obtención"
                    >
                      <Selector name="obtencion">
                        <OpcionesCatalogo lista={opciones.obtenciones} />
                      </Selector>
                    </CampoAccion>
                  </div>
                </div>
              ))}
            </>
          )}

          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <Boton href={volver} variante="texto">
              Cancelar
            </Boton>
            <BotonEnviar>
              {nuevo ? "Registrar título" : "Guardar cambios"}
            </BotonEnviar>
          </div>
        </div>
      </div>
    </FormularioAccion>
  );
}
