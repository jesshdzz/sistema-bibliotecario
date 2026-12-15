"use client";

import { useRef, useState } from "react";
import { EtiquetaLomo } from "@/components/etiqueta-lomo";
import {
  BotonEnviar,
  CampoAccion,
  FormularioAccion,
  useEstadoFormulario,
} from "@/components/formulario-accion";
import { Boton } from "@/components/ui/boton";
import { AreaTexto, Entrada, Opcion, Selector } from "@/components/ui/campo";
import { TIPOS } from "@/lib/biblioteca";
import type { obtenerTitulo, opcionesCatalogo } from "@/lib/catalogo";
import { actualizarTitulo, crearTitulo } from "../acciones";

type Inicial = Omit<
  NonNullable<Awaited<ReturnType<typeof obtenerTitulo>>>,
  "ejemplares"
>;
type OpcionesCatalogo = Awaited<ReturnType<typeof opcionesCatalogo>>;
type Valor = { codigo: string; etiqueta: string };

const TIPOS_AUTOR = {
  personal: "Personal",
  corporativo: "Corporativo",
  congreso: "Congreso",
};

/** Opción vacía + valores activos; si el valor actual ya no está activo se conserva como «(inactivo)». */
function Opciones({
  lista,
  actual,
}: {
  lista: Valor[];
  actual?: string | null;
}) {
  return (
    <>
      <option value="">—</option>
      {actual && !lista.some((v) => v.codigo === actual) && (
        <option value={actual}>{actual} (inactivo)</option>
      )}
      {lista.map((v) => (
        <option key={v.codigo} value={v.codigo}>
          {v.etiqueta}
        </option>
      ))}
    </>
  );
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

function ErrorEjemplares() {
  const { ejemplares } = useEstadoFormulario().errores;
  return ejemplares && <p className="text-sm text-error">{ejemplares}</p>;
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

export function FormularioTitulo({
  inicial,
  opciones,
  nuevo,
  soloLectura,
}: {
  inicial?: Inicial;
  opciones: OpcionesCatalogo;
  nuevo: boolean;
  /** Sin permiso de edición: se ve la ficha, pero no se puede cambiar ni enviar. */
  soloLectura: boolean;
}) {
  const t = inicial;
  const [esTesis, setEsTesis] = useState(t?.esTesis ?? false);
  const [categoriaId, setCategoriaId] = useState(t?.categoriaId ?? "");
  const isbns = useFilas(t?.isbns ?? []);
  const materias = useFilas(t?.materias ?? []);
  const ejemplares = useFilas(
    nuevo ? [{ numeroUtm: "", volumen: "", copia: "", obtencion: "" }] : [],
  );

  const alMarcarTesis = (marcada: boolean) => {
    setEsTesis(marcada);
    const tesis = opciones.categorias.find((c) => c.nombre === "Tesis");
    if (marcada && tesis) setCategoriaId(tesis.id);
  };

  return (
    <FormularioAccion
      accion={nuevo ? crearTitulo : actualizarTitulo}
      className="tarjeta p-6"
    >
      {t && <input type="hidden" name="id" value={t.id} />}
      {/* La fila va dentro: los mensajes de FormularioAccion quedan debajo, a todo el ancho */}
      <fieldset disabled={soloLectura} className="min-w-0">
        <div className="flex flex-col gap-x-6 gap-y-4 sm:flex-row">
          {t?.clasificacionLcc && (
            <EtiquetaLomo signatura={t.clasificacionLcc} />
          )}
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
                  <option value="">—</option>
                  {opciones.categorias.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                    </option>
                  ))}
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
              <CampoAccion
                nombre="clasificacionLcc"
                etiqueta="Clasificación LCC"
              >
                <Entrada
                  mono
                  name="clasificacionLcc"
                  defaultValue={t?.clasificacionLcc ?? ""}
                />
              </CampoAccion>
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
                  <Opciones
                    lista={opciones.paises}
                    actual={t?.paisPublicacion}
                  />
                </Selector>
              </CampoAccion>
              <CampoAccion nombre="idioma" etiqueta="Idioma">
                <Selector name="idioma" defaultValue={t?.idioma ?? ""}>
                  <Opciones lista={opciones.idiomas} actual={t?.idioma} />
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
                      <Opciones lista={opciones.carreras} actual={t?.carrera} />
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

            <h3 className="mt-6 text-lg font-semibold">ISBN y materias</h3>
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
            {materias.filas.map(({ key, valor }, i) => (
              <div key={key} className="flex flex-wrap items-start gap-x-4">
                <div className="min-w-48 flex-1">
                  <CampoAccion nombre={`materias.${i}`} etiqueta="Materia">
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
              Agregar materia
            </Boton>

            {nuevo && (
              <>
                <h3 className="mt-6 text-lg font-semibold">Ejemplares</h3>
                <ErrorEjemplares />
                {ejemplares.filas.map(({ key, valor }, i) => (
                  <div key={key} className="flex flex-wrap items-start gap-x-4">
                    <div className="min-w-40 flex-1">
                      <CampoAccion
                        nombre={`ejemplares.${i}.numeroUtm`}
                        etiqueta="Número UTM"
                      >
                        <Entrada
                          mono
                          required
                          name="numeroUtm"
                          defaultValue={valor.numeroUtm}
                        />
                      </CampoAccion>
                    </div>
                    <div className="min-w-32 flex-1">
                      <CampoAccion
                        nombre={`ejemplares.${i}.volumen`}
                        etiqueta="Volumen"
                      >
                        <Entrada name="volumen" defaultValue={valor.volumen} />
                      </CampoAccion>
                    </div>
                    <div className="min-w-32 flex-1">
                      <CampoAccion
                        nombre={`ejemplares.${i}.copia`}
                        etiqueta="Copia"
                      >
                        <Entrada name="copia" defaultValue={valor.copia} />
                      </CampoAccion>
                    </div>
                    <div className="min-w-40 flex-1">
                      <CampoAccion
                        nombre={`ejemplares.${i}.obtencion`}
                        etiqueta="Obtención"
                      >
                        <Selector
                          name="obtencion"
                          defaultValue={valor.obtencion}
                        >
                          <Opciones lista={opciones.obtenciones} />
                        </Selector>
                      </CampoAccion>
                    </div>
                    <Quitar onClick={() => ejemplares.quitar(key)} />
                  </div>
                ))}
                <Boton
                  variante="contorno"
                  tamano="sm"
                  onClick={() =>
                    ejemplares.agregar({
                      numeroUtm: "",
                      volumen: "",
                      copia: "",
                      obtencion: "",
                    })
                  }
                >
                  Agregar ejemplar
                </Boton>
              </>
            )}

            <div className="mt-6 flex flex-wrap justify-end gap-3">
              {soloLectura ? (
                <Boton href="/admin/catalogo" variante="texto">
                  Volver
                </Boton>
              ) : (
                <>
                  <Boton href="/admin/catalogo" variante="texto">
                    Cancelar
                  </Boton>
                  <BotonEnviar>
                    {nuevo ? "Registrar título" : "Guardar cambios"}
                  </BotonEnviar>
                </>
              )}
            </div>
          </div>
        </div>
      </fieldset>
    </FormularioAccion>
  );
}
