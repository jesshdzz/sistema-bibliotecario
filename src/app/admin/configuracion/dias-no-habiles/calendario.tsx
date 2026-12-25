"use client";

import {
  addTransitionType,
  startTransition,
  useEffect,
  useState,
  ViewTransition,
} from "react";
import { useEstadoFormulario } from "@/components/formulario-accion";
import { Boton } from "@/components/ui/boton";
import { Pista } from "@/components/ui/pista";
import { DIAS, TIPOS_NO_HABIL, type TipoNoHabil } from "@/lib/biblioteca";
import { semanasDe, sumarMeses, textoMes, textoRango } from "@/lib/calendario";
import type { GrupoNoHabil } from "@/lib/configuracion";
import { MARCAS } from "./campos";

const SENTIDOS = { adelante: "adelante", atras: "atras", default: "none" };

const enOrden = (a: string, b: string) => (a < b ? [a, b] : [b, a]);

export function Calendario({
  grupos,
  rango,
  mes,
  hoy,
  alPasarMes,
  alMarcar,
  alElegir,
}: {
  grupos: GrupoNoHabil[];
  /** Lo que hay en los campos; las fechas, vacías si faltan. */
  rango: { del: string; al: string; tipo: TipoNoHabil };
  /** El primero a la vista, `YYYY-MM`. */
  mes: string;
  hoy: string;
  /** Cuántos meses avanza; negativo, retrocede. */
  alPasarMes: (pasos: number) => void;
  /** `al` va vacío mientras solo se ha elegido un día. */
  alMarcar: (del: string, al: string) => void;
  alElegir: (grupo: GrupoNoHabil) => void;
}) {
  const [arrastre, setArrastre] = useState<{ de: string; a: string }>();
  const { pending } = useEstadoFormulario();
  const pasar = (pasos: number) => {
    // Durante un guardado, la transición esperaría a que termine.
    if (pending) alPasarMes(pasos);
    else
      startTransition(() => {
        addTransitionType(pasos > 0 ? "adelante" : "atras");
        alPasarMes(pasos);
      });
  };

  useEffect(() => {
    if (!arrastre) return;
    const soltar = () => {
      setArrastre(undefined);
      if (arrastre.de !== arrastre.a) {
        const [del, al] = enOrden(arrastre.de, arrastre.a);
        alMarcar(del, al);
      }
    };
    const cancelar = (e: KeyboardEvent) => {
      if (e.key === "Escape") setArrastre(undefined);
    };
    window.addEventListener("pointerup", soltar);
    window.addEventListener("keydown", cancelar);
    return () => {
      window.removeEventListener("pointerup", soltar);
      window.removeEventListener("keydown", cancelar);
    };
  });

  const [inicio, fin] = arrastre
    ? enOrden(arrastre.de, arrastre.a)
    : [rango.del, rango.al || rango.del];
  const elegir = (fecha: string) => {
    if (rango.del && !rango.al && rango.del !== fecha) {
      const [del, al] = enOrden(rango.del, fecha);
      alMarcar(del, al);
    } else alMarcar(fecha, "");
  };

  const conFoco = new Set<GrupoNoHabil>();
  const dia = (fecha: string) => {
    const grupo = grupos.find((g) => g.del <= fecha && fecha <= g.al);
    const marcando = !grupo && inicio !== "" && inicio <= fecha && fecha <= fin;
    const marca = grupo
      ? MARCAS[grupo.tipo]
      : marcando
        ? MARCAS[rango.tipo]
        : undefined;
    const esHoy = fecha === hoy;
    const nombre = grupo && TIPOS_NO_HABIL[grupo.tipo];
    const motivo =
      grupo &&
      (grupo.motivo === nombre ? nombre : `${nombre}: ${grupo.motivo}`);
    const primero = grupo && !conFoco.has(grupo);
    if (primero) conFoco.add(grupo);
    const color = marcando
      ? `outline-2 -outline-offset-2 ${MARCAS[rango.tipo].previa}`
      : (marca?.color ?? "hover:bg-base-300");
    const boton = (
      <button
        type="button"
        tabIndex={primero ? 0 : -1}
        aria-label={[textoRango(fecha, fecha), motivo]
          .filter(Boolean)
          .join(", ")}
        aria-current={esHoy ? "date" : undefined}
        className={`flex h-11 w-full cursor-pointer flex-col items-center justify-center rounded-field text-sm leading-none ${color}`}
        onPointerDown={(e) => {
          if (!grupo && e.pointerType === "mouse" && e.button === 0)
            setArrastre({ de: fecha, a: fecha });
        }}
        onPointerEnter={(e) => {
          if (!arrastre) return;
          // Se soltó fuera de la ventana.
          if (e.buttons !== 1) setArrastre(undefined);
          else setArrastre({ ...arrastre, a: fecha });
        }}
        onClick={() => (grupo ? alElegir(grupo) : elegir(fecha))}
      >
        <span
          className={
            esHoy
              ? `flex size-6 items-center justify-center rounded-full font-bold ${grupo ? "bg-base-100 text-base-content" : "bg-base-content text-base-100"}`
              : ""
          }
        >
          {Number(fecha.slice(8))}
        </span>
        {(marca || esHoy) && (
          <span className="mt-0.5 text-[11px] font-semibold">
            {marca?.letra} {esHoy && "Hoy"}
          </span>
        )}
      </button>
    );
    return motivo ? <Pista texto={motivo}>{boton}</Pista> : boton;
  };

  return (
    <div className="relative mt-2 select-none">
      {(
        [
          ["Mes anterior", -1, "left-0", "m15 18-6-6 6-6"],
          ["Mes siguiente", 1, "right-0", "m9 18 6-6-6-6"],
        ] as const
      ).map(([nombre, pasos, lado, trazo]) => (
        <Boton
          key={nombre}
          variante="texto"
          tamano="sm"
          className={`absolute top-0 ${lado}`}
          aria-label={nombre}
          onClick={() => pasar(pasos)}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="size-5"
            aria-hidden="true"
          >
            <path d={trazo} />
          </svg>
        </Boton>
      ))}
      <div className="grid gap-x-8 md:grid-cols-2">
        {[mes, sumarMeses(mes, 1)].map((m, i) => (
          <ViewTransition
            key={m}
            enter={SENTIDOS}
            exit={SENTIDOS}
            update="auto"
            default="none"
          >
            <table
              className={`h-fit w-full table-fixed ${i ? "max-md:hidden" : ""}`}
            >
              <caption
                aria-live="polite"
                className="h-8 content-center font-semibold"
              >
                {textoMes(m)}
              </caption>
              <thead>
                <tr>
                  {DIAS.map((d) => (
                    <th
                      key={d}
                      scope="col"
                      className="py-1 text-sm font-normal text-base-content/70"
                    >
                      <span aria-hidden>{d[0].toUpperCase()}</span>
                      <span className="sr-only">{d}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {semanasDe(m).map((semana) => (
                  <tr key={semana.find(Boolean)}>
                    {semana.map((fecha, d) => (
                      <td key={fecha ?? DIAS[d]} className="p-0.5">
                        {fecha && dia(fecha)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </ViewTransition>
        ))}
      </div>
    </div>
  );
}
