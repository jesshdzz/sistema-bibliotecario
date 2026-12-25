"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { EtiquetaLomo } from "@/components/etiqueta-lomo";
import { CampoAccion, FormularioAccion } from "@/components/formulario-accion";
import { Resaltado } from "@/components/resaltado";
import { Alerta } from "@/components/ui/alerta";
import { Boton } from "@/components/ui/boton";
import { Entrada, Opcion } from "@/components/ui/campo";
import { Mono } from "@/components/ui/tabla";
import { cuandoVence, MODALIDADES, type Modalidad } from "@/lib/biblioteca";
import { leerCredencial, leerUtm } from "@/lib/formatos";
import type { AvisoEscaneo } from "@/lib/prestamos";
import { crearPatron } from "@/lib/resaltado";
import type { Libros } from "@/lib/sugerencias";
import { entregar, sugerirLibros } from "../acciones";
import { BotonMostrador, Mostrador, volverAlEscaneo } from "../mostrador";
import {
  CampoBusqueda,
  Instruccion,
  Sugerencia,
  Sugerencias,
} from "./campo-busqueda";
import {
  Columnas,
  conPersona,
  Hueco,
  Huecos,
  Libro,
  type LibroPapeleta,
  PapeletaNueva,
  Paso,
  PasoPersonaHecho,
  Pasos,
  type Persona,
  Resultado,
} from "./piezas";
import { suena } from "./sonido";

type Lista = { modalidad?: Modalidad; utms: string[] };
type LibroElegido = LibroPapeleta & {
  id: string;
  bloqueo?: string;
};
export type OpcionModalidad = {
  modalidad: Modalidad;
  vence?: ReturnType<typeof cuandoVence>;
  bloqueo?: string;
  estorba?: string;
};
type Ultimo = {
  vez: number;
  escaneado?: string;
  quitado?: LibroElegido;
  sinLibro?: string;
};

const mayuscula = (t: string) => `${t[0].toUpperCase()}${t.slice(1)}`;
const cuantos = (n: number) => `${n} ${n === 1 ? "libro" : "libros"}`;

export function PanelPrestamo({
  usuarioId,
  persona,
  nota,
  opciones,
  modalidad,
  libros,
  avisos,
  maximo,
  cerrado,
  fechas,
  credencialPendiente,
}: {
  usuarioId: string;
  persona: Persona;
  nota?: React.ReactNode;
  opciones: OpcionModalidad[];
  modalidad?: Modalidad;
  libros: LibroElegido[];
  avisos: (AvisoEscaneo & { persona?: string })[];
  maximo: number;
  cerrado?: string;
  fechas?: { min: string; max: string };
  credencialPendiente?: number;
}) {
  const router = useRouter();
  const [ultimo, setUltimo] = useState<Ultimo>({ vez: 0 });
  const [elegida, setElegida] = useState(modalidad);
  const [cambiando, setCambiando] = useState(false);
  const [fecha, setFecha] = useState("");
  const [revisando, revisar] = useTransition();
  const pedida = useRef<Lista>({ utms: [] });

  function cambiar(
    cambio: (lista: Lista) => Partial<Lista>,
    hecho: Omit<Ultimo, "vez"> = {},
  ) {
    const lista = revisando
      ? pedida.current
      : { modalidad, utms: libros.map((l) => l.numeroUtm) };
    const nueva = { ...lista, ...cambio(lista) };
    if (!nueva.utms.length) nueva.modalidad = undefined;
    pedida.current = nueva;
    const p = new URLSearchParams({ usuario: usuarioId });
    if (nueva.modalidad) p.set("modalidad", nueva.modalidad);
    for (const utm of nueva.utms) p.append("utm", utm);
    revisar(() => {
      setUltimo((u) => ({ ...hecho, vez: u.vez + 1 }));
      setCambiando(false);
      router.replace(`?${p}`, { scroll: false });
    });
  }

  const agregar = (utm: string) =>
    cambiar(({ utms }) => ({ utms: [...utms, utm] }), { escaneado: utm });
  const elegirModalidad = (m: Modalidad) => {
    setElegida(m);
    cambiar(() => ({ modalidad: m }));
  };
  function quitar(libro: LibroElegido) {
    volverAlEscaneo();
    cambiar(
      ({ utms }) => ({ utms: utms.filter((u) => u !== libro.numeroUtm) }),
      { quitado: libro },
    );
  }

  async function alEnviar(texto: string): Promise<Libros | undefined> {
    const credencial = leerCredencial(texto);
    if (credencial) return void agregar(credencial);
    if (/^\d+$/.test(texto)) {
      const utm = leerUtm(texto);
      return utm ? void agregar(utm) : undefined;
    }
    const r = await sugerirLibros(texto);
    const [t, otro] = r.titulos;
    if (t && !otro && t.ejemplares.length === 1)
      return void agregar(t.ejemplares[0].numeroUtm);
    suena("mal");
    if (t) return r;
    setUltimo((u) => ({ vez: u.vez + 1, sinLibro: texto }));
  }

  // ---------- Qué pasó con lo último ----------

  const entro = libros.find((l) => l.numeroUtm === ultimo.escaneado);
  const bien = !avisos.length && !entro?.bloqueo;
  const sonar = useRef(false);
  useEffect(() => {
    if (revisando) sonar.current = true;
    else if (sonar.current) {
      sonar.current = false;
      if (ultimo.escaneado) suena(bien ? "bien" : "mal");
    }
  }, [revisando, ultimo, bien]);

  const otraModalidad = opciones.find((o) => !o.bloqueo)?.modalidad;
  const noVan = libros.filter((l) => l.bloqueo);

  // ---------- Qué falta ----------

  const actual = opciones.find((o) => o.modalidad === modalidad);
  const fechaValida =
    fechas && fecha >= fechas.min && fecha <= fechas.max ? fecha : undefined;
  const bloqueo =
    cerrado ??
    (!libros.length
      ? "Falta al menos un libro."
      : !actual
        ? "Falta elegir cómo se lo lleva."
        : noVan.length
          ? "Quita el libro que no va con la modalidad, o cámbiala."
          : (actual.bloqueo ??
            (fechas && !fechaValida
              ? "Falta la fecha de devolución."
              : undefined)));
  const elegir =
    !actual || !!actual.bloqueo || !!noVan.length || !!fechas || cambiando;

  return (
    <Mostrador>
      <FormularioAccion accion={entregar} exigirCambios={false}>
        <Columnas>
          <Pasos>
            <PasoPersonaHecho persona={persona}>{nota}</PasoPersonaHecho>
            <Paso
              numero={2}
              estado="abierto"
              titulo={
                !libros.length
                  ? "¿Qué se lleva?"
                  : libros.length < maximo
                    ? `Lleva ${libros.length} de ${maximo}`
                    : `Lleva ${libros.length} de ${maximo}: no cabe otro`
              }
            >
              <CampoBusqueda
                etiqueta={
                  libros.length
                    ? "Escanea otro libro, o escribe el título, el autor o el número"
                    : "Escanea el código de barras, o escribe el título, el autor o el número"
                }
                icono="barras"
                sugerir={sugerirLibros}
                alEnviar={alEnviar}
              >
                {(datos, texto, hayQueElegir) => (
                  <ListaLibros
                    datos={datos}
                    texto={texto}
                    hayQueElegir={hayQueElegir}
                    puestos={libros.map((l) => l.numeroUtm)}
                    alElegir={agregar}
                  />
                )}
              </CampoBusqueda>
              <div aria-live="polite">
                {ultimo.sinLibro ? (
                  <Resultado
                    key={ultimo.vez}
                    tono="error"
                    texto={`No hay ningún libro con «${ultimo.sinLibro}»`}
                    detalle="Revisa cómo está escrito o búscalo en Libros."
                  />
                ) : (
                  <div key={ultimo.vez}>
                    {avisos.map((a, i) => (
                      <Resultado
                        // biome-ignore lint/suspicious/noArrayIndexKey: el mismo número puede venir dos veces
                        key={i}
                        tono={a.tono}
                        texto={a.texto}
                        detalle={a.detalle}
                      >
                        {a.persona ? (
                          <Boton
                            href={conPersona(a.persona)}
                            variante="contorno"
                            tamano="xs"
                          >
                            Empezar uno para esa persona
                          </Boton>
                        ) : (
                          a.desconocido && (
                            <Boton
                              href="/admin/catalogo"
                              variante="contorno"
                              tamano="xs"
                            >
                              Buscar en Libros
                            </Boton>
                          )
                        )}
                      </Resultado>
                    ))}
                    {entro &&
                      !avisos.some((a) => a.utm === entro.numeroUtm) &&
                      (entro.bloqueo ? (
                        <Resultado
                          tono="warning"
                          texto={entro.bloqueo}
                          detalle={entro.titulo}
                        >
                          {otraModalidad && (
                            <Boton
                              variante="contorno"
                              tamano="xs"
                              onClick={() => {
                                volverAlEscaneo();
                                elegirModalidad(otraModalidad);
                              }}
                            >
                              Cambiar a «{MODALIDADES[otraModalidad]}»
                            </Boton>
                          )}
                          <Boton
                            variante="contorno"
                            tamano="xs"
                            onClick={() => quitar(entro)}
                          >
                            Quitar el libro
                          </Boton>
                        </Resultado>
                      ) : (
                        <Resultado
                          tono="success"
                          texto={entro.titulo}
                          detalle={`Entró a la papeleta. Lleva ${libros.length} de ${maximo}.`}
                        />
                      ))}
                    {ultimo.quitado && (
                      <Resultado
                        tono="warning"
                        texto="Libro quitado"
                        detalle={ultimo.quitado.titulo}
                      >
                        <Boton
                          variante="contorno"
                          tamano="xs"
                          onClick={() => {
                            volverAlEscaneo();
                            if (ultimo.quitado)
                              agregar(ultimo.quitado.numeroUtm);
                          }}
                        >
                          Volver a ponerlo
                        </Boton>
                      </Resultado>
                    )}
                  </div>
                )}
              </div>
            </Paso>
            {!libros.length ? (
              <Paso numero={3} estado="pendiente" titulo="¿Cómo se lo lleva?" />
            ) : !elegir ? (
              <Paso
                numero={3}
                estado="hecho"
                titulo={
                  <>
                    <strong className="font-semibold">
                      {MODALIDADES[actual.modalidad]}
                    </strong>
                    {actual.vence && (
                      <span className="text-base-content/70">
                        , vence {actual.vence.frase}
                      </span>
                    )}
                  </>
                }
                accion={
                  <Boton
                    variante="texto"
                    tamano="sm"
                    className="max-sm:-ml-3"
                    onClick={() => {
                      volverAlEscaneo();
                      setCambiando(true);
                    }}
                  >
                    Cambiar modalidad
                  </Boton>
                }
              />
            ) : (
              <Paso numero={3} estado="abierto" titulo="¿Cómo se lo lleva?">
                <fieldset className="aparece mt-2 space-y-2">
                  <legend className="sr-only">Modalidad</legend>
                  {opciones.map((o) => {
                    const estorba = libros.find(
                      (l) => l.numeroUtm === o.estorba,
                    );
                    return (
                      <div key={o.modalidad}>
                        <Opcion
                          tipo="radio"
                          tarjeta
                          name="eleccion"
                          value={o.modalidad}
                          disabled={!!o.bloqueo}
                          checked={
                            (revisando ? elegida : modalidad) === o.modalidad
                          }
                          onChange={() => elegirModalidad(o.modalidad)}
                          onClick={() => {
                            if (o.modalidad !== modalidad) return;
                            setCambiando(false);
                            volverAlEscaneo();
                          }}
                          etiqueta={
                            <span className="grid min-w-0 flex-1 gap-x-4 sm:grid-cols-[7rem_minmax(0,1fr)]">
                              <span className="font-semibold">
                                {MODALIDADES[o.modalidad]}
                              </span>
                              <span>
                                {o.bloqueo ??
                                  (o.vence
                                    ? `Vence ${o.vence.frase}`
                                    : fechaValida
                                      ? `Vence el ${dia(fechaValida)}, al cierre`
                                      : "Tú eliges la fecha de devolución")}
                              </span>
                            </span>
                          }
                        />
                        {estorba && (
                          <Boton
                            variante="texto"
                            color="error"
                            tamano="xs"
                            className="mt-1 ml-9"
                            onClick={() => quitar(estorba)}
                          >
                            Quitar ese libro
                          </Boton>
                        )}
                      </div>
                    );
                  })}
                </fieldset>
                {fechas && (
                  <div className="aparece mt-2">
                    <CampoAccion
                      nombre="fecha"
                      etiqueta="¿Qué día lo devuelve?"
                      ayuda={`Vence al cierre de ese día. A más tardar, el ${dia(fechas.max)}.`}
                      obligatorio
                    >
                      <Entrada
                        type="date"
                        name="fecha"
                        min={fechas.min}
                        max={fechas.max}
                        value={fecha}
                        onChange={(e) => setFecha(e.target.value)}
                        className="w-full sm:w-52"
                      />
                    </CampoAccion>
                  </div>
                )}
              </Paso>
            )}
          </Pasos>

          <PapeletaNueva
            persona={persona}
            lugares={
              <>
                <input type="hidden" name="usuario" value={usuarioId} />
                <input type="hidden" name="modalidad" value={modalidad ?? ""} />
                {libros.map((l) => (
                  <div key={l.id} className="aparece">
                    <input type="hidden" name="ejemplar" value={l.id} />
                    <Libro libro={l}>
                      {l.bloqueo && (
                        <p className="text-sm text-error">{l.bloqueo}</p>
                      )}
                      <Boton
                        variante="texto"
                        color="error"
                        tamano="xs"
                        className="-ml-2"
                        aria-label={`Quitar el ${l.numeroUtm}`}
                        onClick={() => quitar(l)}
                      >
                        Quitar
                      </Boton>
                    </Libro>
                  </div>
                ))}
                <Huecos
                  libres={maximo - libros.length}
                  vacia={!libros.length}
                  falta={!libros.length}
                />
              </>
            }
            vence={
              actual &&
              !actual.bloqueo &&
              (fechas ? fechaValida : actual.vence) ? (
                <div
                  key={`${modalidad}${fechaValida}`}
                  className="aparece"
                  aria-live="polite"
                >
                  <p className="text-xl leading-snug font-semibold">
                    {fechaValida
                      ? mayuscula(dia(fechaValida))
                      : actual.vence &&
                        `${mayuscula(actual.vence.fecha)}, ${actual.vence.hora}`}
                  </p>
                  <p className="text-sm text-base-content/70">
                    {[
                      fechaValida
                        ? "Al cierre de ese día"
                        : actual.vence?.cerca,
                      MODALIDADES[actual.modalidad],
                    ]
                      .filter(Boolean)
                      .join(". ")}
                  </p>
                </div>
              ) : (
                <Hueco falta={!!libros.length}>
                  {fechas && !actual?.bloqueo
                    ? "Falta la fecha de devolución"
                    : "Falta elegir cómo se lo lleva"}
                </Hueco>
              )
            }
          >
            {credencialPendiente !== undefined && (
              <Alerta tono="info" className="mb-2">
                Su credencial sigue en la biblioteca desde el préstamo{" "}
                {credencialPendiente}. Si la marcas aquí, pasa a este préstamo.
              </Alerta>
            )}
            <Opcion
              tipo="checkbox"
              name="credencial"
              value="1"
              etiqueta="La biblioteca se queda con su credencial"
            />
            <p
              aria-live="polite"
              className={`my-3 font-semibold ${bloqueo ? "text-warning" : "text-success"}`}
            >
              {bloqueo ?? "Todo listo."}
            </p>
            <BotonMostrador
              grande
              bloqueo={bloqueo}
              revisando={revisando}
              ocupado="Entregando…"
            >
              {libros.length
                ? `Entregar ${cuantos(libros.length)}`
                : "Entregar"}
            </BotonMostrador>
          </PapeletaNueva>
        </Columnas>
      </FormularioAccion>
    </Mostrador>
  );
}

const dia = (fecha: string) => cuandoVence(`${fecha}T18:00:00Z`).fecha;

// Un título puede tener más de cien ejemplares.
const MAX_EJEMPLARES = 12;

function ListaLibros({
  datos: { titulos, hayMas },
  texto,
  hayQueElegir,
  puestos,
  alElegir,
}: {
  datos: Libros;
  texto: string;
  hayQueElegir: boolean;
  puestos: string[];
  alElegir: (utm: string) => void;
}) {
  if (!titulos.length)
    return (
      <Instruccion>
        Ningún libro coincide con «{texto}» hasta ahora.
      </Instruccion>
    );
  const patron = crearPatron({ inicio: texto.split(/\s+/) });
  return (
    <>
      <Instruccion atencion={hayQueElegir}>
        Elige el número que trae la etiqueta del libro que tienes en la mano.
      </Instruccion>
      <Sugerencias>
        {titulos.map((t) => {
          const deMas = t.ejemplares.length - MAX_EJEMPLARES;
          return (
            // biome-ignore lint/a11y/useSemanticElements: un fieldset no puede ir dentro de una lista de opciones
            <div
              key={t.id}
              role="group"
              aria-label={t.titulo}
              className="flex gap-3 border-b border-base-300 px-4 py-3 last:border-b-0"
            >
              {t.signatura && (
                <EtiquetaLomo signatura={t.signatura} patron={patron} />
              )}
              <div className="min-w-0">
                <p className="font-semibold leading-snug wrap-anywhere">
                  <Resaltado texto={t.titulo} patron={patron} />
                </p>
                <p className="text-sm text-base-content/70 wrap-anywhere">
                  {t.autor && <Resaltado texto={t.autor} patron={patron} />}
                  {t.soloSala && `${t.autor ? ". " : ""}Solo en la biblioteca`}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {t.ejemplares.slice(0, MAX_EJEMPLARES).map((e) => {
                    const motivo =
                      e.motivo ??
                      (puestos.includes(e.numeroUtm) ? "ya está" : undefined);
                    return (
                      <Sugerencia
                        key={e.numeroUtm}
                        bloqueada={!!motivo}
                        alElegir={() => alElegir(e.numeroUtm)}
                        className={(activa) =>
                          `min-h-9 min-w-16 rounded-selector border px-2 py-1 ${
                            motivo
                              ? "cursor-not-allowed border-dashed border-base-content/50 text-base-content/70"
                              : `border-t-4 border-base-300 border-t-primary hover:bg-primary hover:text-primary-content ${activa ? "bg-primary text-primary-content" : "bg-base-200"}`
                          }`
                        }
                      >
                        <Mono>{e.numeroUtm}</Mono>
                        {motivo && <span className="text-xs"> {motivo}</span>}
                      </Sugerencia>
                    );
                  })}
                  {deMas > 0 && (
                    <span className="text-sm text-base-content/70">
                      y {deMas} más: escribe el número de la etiqueta.
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </Sugerencias>
      {hayMas && (
        <Instruccion>
          Hay más: escribe otra palabra del título o el autor.
        </Instruccion>
      )}
    </>
  );
}
