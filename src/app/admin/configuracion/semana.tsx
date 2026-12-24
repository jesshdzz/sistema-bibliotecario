"use client";

import { type PointerEvent, useEffect, useRef, useState } from "react";
import { Boton } from "@/components/ui/boton";
import { DIAS, MODALIDADES } from "@/lib/biblioteca";
import {
  bloqueDe,
  dibujarDia,
  type EstadoHorario,
  FIN_EJE,
  finSolicitudes,
  inicioEje,
  type Modo,
  minutos,
  mover,
  unirIguales,
} from "@/lib/horario";

type Gesto = {
  dia: number;
  modo: Modo | "nuevo";
  /** Dónde empezó, en pantalla y en minutos. */
  x: number;
  desde: number;
  minPorPx: number;
  movio: boolean;
};

const BORDES = [
  ["desde", "Abre", "-translate-x-1/2"],
  ["hasta", "Fin de las solicitudes", "-translate-x-3/4"],
  ["fin", "Cierra", "-translate-x-1/4"],
] as const;
const TECLAS: Record<string, number> = {
  ArrowLeft: -1,
  ArrowDown: -1,
  ArrowRight: 1,
  ArrowUp: 1,
  Home: -FIN_EJE,
  End: FIN_EJE,
};

/** El horario dibujado. `guardado` es de donde parte cada arrastre; `visto`, lo que se pinta mientras dura. */
export function Semana({
  guardado,
  visto,
  elegido,
  alElegir,
  alVer,
  alCambiar,
  alAbrir,
}: {
  guardado: EstadoHorario;
  visto: EstadoHorario;
  elegido?: number;
  alElegir: (dia?: number) => void;
  alVer: (estado?: EstadoHorario) => void;
  alCambiar: (estado: EstadoHorario, clave?: string) => void;
  alAbrir: (dia: number) => void;
}) {
  const [gesto, setGesto] = useState<Gesto>();
  const arrastrado = useRef(false);
  const { bloques, ventana } = visto;
  const inicio = inicioEje(guardado.bloques);
  const moviendoVentana = gesto?.movio === true && gesto.modo === "hasta";
  const pos = (min: number) => ((min - inicio) / (FIN_EJE - inicio)) * 100;

  useEffect(() => {
    if (!gesto) return;
    const seMovio = (e: globalThis.PointerEvent) =>
      gesto.movio || Math.abs(e.clientX - gesto.x) >= 4;
    const resultado = (e: globalThis.PointerEvent) => {
      const { dia, modo, desde } = gesto;
      const delta = (e.clientX - gesto.x) * gesto.minPorPx;
      return modo === "nuevo"
        ? dibujarDia(guardado, dia, desde, desde + delta)
        : mover(guardado, dia, modo, delta);
    };
    const terminar = () => {
      setGesto(undefined);
      alVer(undefined);
    };
    const alMover = (e: globalThis.PointerEvent) => {
      if (!seMovio(e)) return;
      if (!gesto.movio) {
        setGesto({ ...gesto, movio: true });
        alElegir(gesto.dia);
      }
      alVer(resultado(e));
    };
    const alSoltar = (e: globalThis.PointerEvent) => {
      terminar();
      if (!seMovio(e)) return;
      arrastrado.current = true;
      const final = resultado(e);
      alCambiar({
        ...final,
        bloques: unirIguales(final.bloques, gesto.dia),
      });
    };
    const alCancelar = () => {
      arrastrado.current = gesto.movio;
      terminar();
    };
    const conEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") alCancelar();
    };
    window.addEventListener("pointermove", alMover);
    window.addEventListener("pointerup", alSoltar);
    window.addEventListener("pointercancel", alCancelar);
    window.addEventListener("keydown", conEscape);
    return () => {
      window.removeEventListener("pointermove", alMover);
      window.removeEventListener("pointerup", alSoltar);
      window.removeEventListener("pointercancel", alCancelar);
      window.removeEventListener("keydown", conEscape);
    };
  });

  const agarrar = (e: PointerEvent, dia: number, modo: Gesto["modo"]) => {
    arrastrado.current = false;
    if (e.button !== 0) return;
    // Con el dedo, solo la barra ya elegida: las demás dejan desplazar la página.
    if (e.pointerType !== "mouse" && (modo === "nuevo" || dia !== elegido))
      return;
    const carril = e.currentTarget.closest("[data-dia]");
    if (!carril) return;
    const { left, width } = carril.getBoundingClientRect();
    const minPorPx = (FIN_EJE - inicio) / width;
    setGesto({
      dia,
      modo,
      x: e.clientX,
      desde: inicio + (e.clientX - left) * minPorPx,
      minPorPx,
      movio: false,
    });
  };

  const carril = (nombre: string, dia: number) => {
    const b = bloqueDe(bloques, dia);
    if (!b)
      return (
        <div
          className="absolute inset-0 flex cursor-crosshair items-center gap-2 pl-2 text-sm text-base-content/70"
          onPointerDown={(e) => agarrar(e, dia, "nuevo")}
        >
          Cerrado
          <Boton
            variante="texto"
            tamano="xs"
            className="underline"
            onClick={() => {
              if (!arrastrado.current) alAbrir(dia);
            }}
          >
            Abrir el {nombre}
          </Boton>
        </div>
      );
    if (!b.desde || b.fin <= b.desde)
      return (
        <Boton
          variante="texto"
          color="error"
          tamano="xs"
          className="absolute inset-y-0 left-0 my-auto underline"
          onClick={() => alElegir(dia)}
        >
          Corregir las horas del {nombre}
        </Boton>
      );

    const desde = minutos(b.desde);
    const fin = minutos(b.fin);
    const hasta = Math.max(desde, minutos(finSolicitudes(b, ventana)));
    const lugar = {
      desde: 0,
      hasta: ((hasta - desde) / (fin - desde)) * 100,
      fin: 100,
    };
    const horas = {
      desde: b.desde,
      hasta: finSolicitudes(b, ventana),
      fin: b.fin,
    };
    const primero = b.dias[0] === dia;
    const suyo = elegido !== undefined && b.dias.includes(elegido);
    const apagado = elegido !== undefined && !suyo;
    const activo = gesto?.movio && gesto.dia === dia ? gesto.modo : undefined;
    const letrero =
      activo &&
      {
        desde: { en: desde, texto: `Abre a las ${b.desde}` },
        hasta: {
          en: hasta,
          texto: `${ventana} minutos para recoger, todos los días`,
        },
        fin: { en: fin, texto: `Cierra a las ${b.fin}` },
        todo: { en: desde, texto: `De ${b.desde} a ${b.fin}` },
        nuevo: { en: desde, texto: `De ${b.desde} a ${b.fin}` },
      }[activo];
    return (
      <>
        <div
          className={`group absolute inset-y-1.5 rounded-field ${suyo ? "outline-2 outline-offset-2 outline-base-content" : ""} ${elegido === dia ? "touch-none" : "touch-pan-y"}`}
          style={{ left: `${pos(desde)}%`, width: `${pos(fin) - pos(desde)}%` }}
        >
          <button
            type="button"
            aria-pressed={elegido === dia}
            aria-label={`${nombre}, de ${b.desde} a ${b.fin}. Se solicita hasta las ${horas.hasta}. Editar`}
            className="absolute inset-0 flex w-full cursor-grab rounded-field"
            onPointerDown={(e) =>
              agarrar(
                e,
                dia,
                (e.target as HTMLElement).dataset.raya ? "fin" : "todo",
              )
            }
            onClick={(e) => {
              if (!arrastrado.current || !e.detail)
                alElegir(elegido === dia ? undefined : dia);
            }}
          >
            <span
              className={`@container h-full content-center rounded-l-field text-[13px] ${apagado ? "bg-primary/25 text-base-content" : "bg-primary text-primary-content"}`}
              style={{ width: `${lugar.hasta}%` }}
            >
              {primero && (
                <span className="flex items-center justify-between gap-2 px-2.5">
                  <span className="hidden @min-[3.5rem]:inline">{b.desde}</span>
                  {b.modalidades.length < Object.keys(MODALIDADES).length && (
                    <span className="hidden min-w-0 truncate @min-[12rem]:inline">
                      {b.modalidades.map((m) => MODALIDADES[m]).join(", ")}
                    </span>
                  )}
                  <span className="hidden @min-[7rem]:inline">
                    {horas.hasta}
                  </span>
                </span>
              )}
            </span>
            <span
              data-raya="si"
              className={`rayado h-full flex-1 rounded-r-field border border-primary ${apagado ? "opacity-40" : ""}`}
            />
          </button>
          {BORDES.map(([modo, etiqueta, corrido]) => {
            const aLaVista =
              elegido === dia || (modo === "hasta" && moviendoVentana);
            return (
              <span
                key={modo}
                role="slider"
                aria-hidden={elegido !== dia}
                tabIndex={elegido === dia ? 0 : -1}
                aria-label={etiqueta}
                aria-valuemin={inicio}
                aria-valuemax={FIN_EJE}
                aria-valuenow={minutos(horas[modo])}
                aria-valuetext={
                  modo === "hasta"
                    ? `${horas.hasta}, ${ventana} minutos para recoger, todos los días`
                    : horas[modo]
                }
                className={`absolute -inset-y-0.5 w-3 cursor-ew-resize rounded-selector border-2 border-base-content bg-base-100 bg-clip-padding ${corrido} ${aLaVista ? "" : "opacity-0 group-hover:opacity-100"}`}
                style={{ left: `${lugar[modo]}%` }}
                onPointerDown={(e) => agarrar(e, dia, modo)}
                onKeyDown={(e) => {
                  const pasos = TECLAS[e.key];
                  if (!pasos) return;
                  e.preventDefault();
                  alCambiar(
                    mover(
                      guardado,
                      dia,
                      modo,
                      pasos * (modo === "hasta" ? 5 : 10),
                    ),
                    `tecla ${modo} ${dia}`,
                  );
                }}
              />
            );
          })}
        </div>
        {primero && (
          <span
            className="pointer-events-none absolute inset-y-0 content-center pl-2.5 text-[13px] text-base-content/70 max-sm:hidden"
            style={{ left: `${pos(fin)}%` }}
          >
            {b.fin}
          </span>
        )}
        {letrero && (
          <span
            className="pointer-events-none absolute bottom-full z-10 -translate-x-1/2 rounded-field bg-neutral px-2 py-0.5 text-sm font-semibold whitespace-nowrap text-neutral-content"
            style={{ left: `clamp(4rem, ${pos(letrero.en)}%, 100% - 4rem)` }}
          >
            {letrero.texto}
          </span>
        )}
      </>
    );
  };

  const horasEje = [];
  for (let h = inicio / 60; h <= 24; h += 2) horasEje.push(h);
  return (
    <div className="grid grid-cols-[2.25rem_1fr] text-sm select-none sm:grid-cols-[5.25rem_1fr] sm:pr-10">
      <div
        aria-hidden
        className="relative col-start-2 h-6 text-[13px] text-base-content/70"
      >
        {horasEje.map((h) => (
          <span
            key={h}
            className="absolute -translate-x-1/2 max-sm:even:hidden"
            style={{ left: `${pos(h * 60)}%` }}
          >
            {h}
          </span>
        ))}
      </div>
      {DIAS.map((nombre, i) => (
        <div key={nombre} className="col-span-2 grid grid-cols-subgrid">
          <span className="content-center border-t border-base-300 capitalize">
            {nombre.slice(0, 3)}
            <span className="max-sm:hidden">{nombre.slice(3)}</span>
          </span>
          <div
            data-dia={i + 1}
            className="cuadricula relative h-11 border-t border-base-300"
            style={
              {
                "--paso": `${(120 / (FIN_EJE - inicio)) * 100}%`,
              } as React.CSSProperties
            }
          >
            {carril(nombre, i + 1)}
          </div>
        </div>
      ))}
    </div>
  );
}
