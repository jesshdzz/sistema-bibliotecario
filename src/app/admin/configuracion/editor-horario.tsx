"use client";

import { useEffect, useRef, useState } from "react";
import {
  BotonEnviar,
  ErrorCampo,
  useEstadoFormulario,
} from "@/components/formulario-accion";
import { Boton } from "@/components/ui/boton";
import { Campo, Entrada, Grupo, Interruptores } from "@/components/ui/campo";
import { EntradaRestringida } from "@/components/ui/entrada-restringida";
import {
  DIAS,
  MODALIDADES,
  type Modalidad,
  textoDias,
  textoHorario,
} from "@/lib/biblioteca";
import {
  abrirDia,
  alternarDia,
  alternarModalidad,
  type Bloque,
  bloqueDe,
  cambiarBloque,
  cerrarDia,
  type EstadoHorario,
  erroresHorario,
  finSolicitudes,
  separar,
  unirIguales,
} from "@/lib/horario";
import { Semana } from "./semana";

const HORARIO = "biblioteca.horario";
const VENTANA = "prestamo.ventana_recogida_min";
const OPCIONES_DIAS = DIAS.map(
  (d, i) => [i + 1, d[0].toUpperCase(), d] as const,
);
const OPCIONES_MODALIDADES = (Object.keys(MODALIDADES) as Modalidad[]).map(
  (m) => [m, MODALIDADES[m]] as const,
);

const enTexto = (bloques: Bloque[]) =>
  JSON.stringify([...bloques].sort((a, b) => a.dias[0] - b.dias[0]));

export function EditorHorario(inicial: EstadoHorario) {
  const { estado } = useEstadoFormulario();
  const [previo, setPrevio] = useState({ estado, guardados: 0 });
  if (previo.estado !== estado)
    setPrevio({
      estado,
      guardados: previo.guardados + (estado?.mensaje ? 1 : 0),
    });
  return (
    <Editor
      key={`${previo.guardados} ${JSON.stringify(inicial)}`}
      {...inicial}
    />
  );
}

function Editor(inicial: EstadoHorario) {
  const { corregir, revisar } = useEstadoFormulario();
  const [{ pasado, actual }, setHistoria] = useState({
    pasado: [] as EstadoHorario[],
    actual: inicial,
    clave: "",
  });
  const [arrastre, setArrastre] = useState<EstadoHorario>();
  const [elegido, setElegido] = useState<number>();
  const raiz = useRef<HTMLDivElement>(null);
  const campoHorario = useRef<HTMLInputElement>(null);
  const campoVentana = useRef<HTMLInputElement>(null);
  const enfocar = useRef<number>(undefined);

  const visto = arrastre ?? actual;
  const bloque =
    elegido === undefined ? undefined : bloqueDe(visto.bloques, elegido);
  const errores = erroresHorario(visto);
  const [error = ""] = erroresHorario(actual);

  const cambiar = (nuevo: EstadoHorario, clave = "") => {
    if (JSON.stringify(nuevo) === JSON.stringify(actual)) return;
    corregir(HORARIO);
    setHistoria((h) => ({
      pasado: clave && clave === h.clave ? h.pasado : [...h.pasado, h.actual],
      actual: nuevo,
      clave,
    }));
  };
  const cambiarBloques = (bloques: Bloque[], clave?: string) =>
    cambiar({ ...actual, bloques }, clave);
  const deshacer = () =>
    setHistoria((h) => ({
      pasado: h.pasado.slice(0, -1),
      actual: h.pasado.at(-1) ?? h.actual,
      clave: "",
    }));
  const elegirYEnfocar = (dia: number, sigue = true) => {
    setElegido(sigue ? dia : undefined);
    enfocar.current = dia;
  };

  useEffect(() => {
    const [horario, ventana] = [campoHorario.current, campoVentana.current];
    if (!horario || !ventana) return;
    horario.value = enTexto(actual.bloques);
    ventana.value = String(visto.ventana);
    ventana.setCustomValidity(error);
  }, [actual, visto.ventana, error]);
  useEffect(revisar);

  useEffect(() => {
    if (enfocar.current === undefined) return;
    raiz.current
      ?.querySelector<HTMLElement>(`[data-dia="${enfocar.current}"] button`)
      ?.focus();
    enfocar.current = undefined;
  });

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: solo es el atajo de «Deshacer»
    <div
      ref={raiz}
      data-campo={HORARIO}
      onKeyDown={(e) => {
        if (
          e.key === "z" &&
          (e.ctrlKey || e.metaKey) &&
          !e.shiftKey &&
          !(e.target instanceof HTMLInputElement)
        ) {
          e.preventDefault();
          deshacer();
        }
      }}
    >
      <input
        ref={campoHorario}
        name={HORARIO}
        defaultValue={enTexto(inicial.bloques)}
        hidden
      />
      <p className="text-sm text-base-content/70">
        Arrastra una barra, o uno de sus bordes, para cambiar las horas. Haz
        clic en ella para escribirlas.
      </p>
      <div className="my-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
        <span className="flex items-center gap-2">
          <span aria-hidden className="h-3.5 w-7 rounded-selector bg-primary" />
          Se puede solicitar
        </span>
        <span
          data-campo={VENTANA}
          className="flex flex-wrap items-center gap-2"
        >
          <span
            aria-hidden
            className="rayado h-3.5 w-7 rounded-selector border border-primary"
          />
          Últimos
          <EntradaRestringida
            ref={campoVentana}
            admite="digitos"
            type="number"
            name={VENTANA}
            min={1}
            required
            aria-label="Minutos para recoger una solicitud"
            defaultValue={inicial.ventana}
            className="w-20"
            onChange={(e) => {
              const ventana = Number(e.target.value);
              if (ventana > 0) cambiar({ ...actual, ventana }, VENTANA);
            }}
            onBlur={(e) => {
              e.target.value = String(actual.ventana);
              revisar();
            }}
          />
          minutos: solo recoger y devolver
        </span>
      </div>
      <Semana
        guardado={actual}
        visto={visto}
        elegido={elegido}
        alElegir={setElegido}
        alVer={setArrastre}
        alCambiar={cambiar}
        alAbrir={(dia) => {
          cambiarBloques(abrirDia(actual.bloques, dia, "09:00", "14:00"));
          elegirYEnfocar(dia);
        }}
      />
      <div aria-live="polite" className="mt-2 text-sm text-error">
        {errores.map((e) => (
          <p key={e}>{e}</p>
        ))}
      </div>
      <ErrorCampo nombre={HORARIO} />
      <ErrorCampo nombre={VENTANA} />
      {bloque && elegido !== undefined && (
        <div className="aparece mt-4 rounded-box border-t-4 border-primary bg-base-200 p-4">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <p className="font-semibold">
              {bloque.desde && bloque.fin
                ? textoHorario([bloque])[0]
                : textoDias(bloque.dias)}
            </p>
            <div className="-mx-3 flex flex-wrap">
              {bloque.dias.length > 1 && (
                <Boton
                  variante="texto"
                  tamano="sm"
                  onClick={() => {
                    cambiarBloques(separar(actual.bloques, elegido));
                    elegirYEnfocar(elegido);
                  }}
                >
                  Separar el {DIAS[elegido - 1]}
                </Boton>
              )}
              <Boton
                variante="texto"
                color="error"
                tamano="sm"
                onClick={() => {
                  cambiarBloques(cerrarDia(actual.bloques, elegido));
                  elegirYEnfocar(elegido, false);
                }}
              >
                Cerrar el {DIAS[elegido - 1]}
              </Boton>
              <Boton
                variante="texto"
                tamano="sm"
                onClick={() => {
                  cambiarBloques(unirIguales(actual.bloques, elegido));
                  elegirYEnfocar(elegido, false);
                }}
              >
                Listo
              </Boton>
            </div>
          </div>
          <div className="flex flex-wrap gap-x-6">
            <Grupo etiqueta="Días">
              <Interruptores
                opciones={OPCIONES_DIAS}
                puestos={bloque.dias}
                alAlternar={(dia) => {
                  cambiarBloques(alternarDia(actual.bloques, elegido, dia));
                  if (dia === elegido)
                    setElegido(bloque.dias.find((d) => d !== dia));
                }}
              />
            </Grupo>
            {(
              [
                ["desde", "Abre"],
                ["fin", "Cierra"],
              ] as const
            ).map(([campo, etiqueta]) => (
              <Campo key={campo} etiqueta={etiqueta}>
                <Entrada
                  type="time"
                  className="w-36"
                  value={bloque[campo]}
                  onChange={(e) =>
                    cambiarBloques(
                      cambiarBloque(actual.bloques, elegido, {
                        [campo]: e.target.value,
                      }),
                      `${campo} ${elegido}`,
                    )
                  }
                />
              </Campo>
            ))}
            <Grupo etiqueta="Modalidades">
              <Interruptores
                opciones={OPCIONES_MODALIDADES}
                puestos={bloque.modalidades}
                alAlternar={(m) =>
                  cambiarBloques(alternarModalidad(actual.bloques, elegido, m))
                }
              />
            </Grupo>
          </div>
          {!errores.length && (
            <p className="mt-2 text-sm text-base-content/70">
              Se puede solicitar hasta las{" "}
              {finSolicitudes(bloque, visto.ventana)}.
            </p>
          )}
        </div>
      )}
      <div className="mt-4 flex justify-between">
        <Boton
          variante="contorno"
          bloqueo={pasado.length ? undefined : "No hay cambios que deshacer."}
          onClick={deshacer}
        >
          Deshacer
        </Boton>
        <BotonEnviar>Guardar cambios</BotonEnviar>
      </div>
    </div>
  );
}
