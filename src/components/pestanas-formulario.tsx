"use client";

import {
  type KeyboardEvent,
  startTransition,
  useEffect,
  useId,
  useRef,
  useState,
  ViewTransition,
} from "react";
import { irAlCampo, useEstadoFormulario } from "@/components/formulario-accion";
import { Boton } from "@/components/ui/boton";
import { Obligatorio, requeridosLlenos } from "@/components/ui/campo";
import { Insignia } from "@/components/ui/insignia";

type Seccion = {
  etiqueta: string;
  grupos?: string[];
  contenido: React.ReactNode;
};

const TECLAS: Record<string, (i: number, total: number) => number> = {
  ArrowRight: (i, total) => (i + 1) % total,
  ArrowLeft: (i, total) => (i - 1 + total) % total,
  Home: () => 0,
  End: (_, total) => total - 1,
};

export function PestanasFormulario({
  etiqueta,
  secciones,
  children,
}: {
  etiqueta: string;
  secciones: Seccion[];
  children: React.ReactNode;
}) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const { estado, obligatorios, pending } = useEstadoFormulario();
  const [activa, setActiva] = useState(0);
  const [marcas, setMarcas] = useState("");
  const destino = useRef<string>(undefined);

  const paneles = () => [
    ...(ref.current?.querySelectorAll<HTMLElement>("[role=tabpanel]") ?? []),
  ];
  const revisar = () =>
    setMarcas(
      paneles()
        .map((panel, i) => {
          if (panel.querySelector("[data-error]")) return "error";
          const falta = obligatorios.some((n) => {
            const campos = [
              ...panel.querySelectorAll<HTMLInputElement>(`[name="${n}"]`),
            ];
            return (
              (campos.length > 0 || secciones[i].grupos?.includes(n)) &&
              !campos.some((c) => c.value.trim())
            );
          });
          return falta || !requeridosLlenos(panel) ? "falta" : "";
        })
        .join(),
    );
  useEffect(revisar);

  const abrir = (i: number, foco?: string) => {
    destino.current = foco;
    setActiva(i);
  };
  const elegir = (i: number, foco?: string) =>
    pending ? abrir(i, foco) : startTransition(() => abrir(i, foco));

  // biome-ignore lint/correctness/useExhaustiveDependencies: solo al llegar una respuesta, no mientras se corrige
  useEffect(() => {
    const i = paneles().findIndex((p) => p.querySelector("[data-error]"));
    if (i >= 0) abrir(i, "[data-error]");
  }, [estado]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: al abrir una pestaña
  useEffect(() => {
    if (destino.current)
      irAlCampo(paneles()[activa]?.querySelector(destino.current));
    destino.current = undefined;
  }, [activa]);

  const alPresionar = (e: KeyboardEvent<HTMLButtonElement>) => {
    const i = TECLAS[e.key]?.(activa, secciones.length);
    if (i === undefined) return;
    e.preventDefault();
    elegir(i);
    document.getElementById(`${id}-${i}`)?.focus();
  };

  const siguiente = secciones[activa + 1];
  return (
    <div
      ref={ref}
      onInput={revisar}
      onInvalidCapture={(e) => {
        const panel = (e.target as Element).closest<HTMLElement>(
          "[role=tabpanel]",
        );
        if (panel?.hidden && !paneles()[activa]?.querySelector(":invalid"))
          abrir(paneles().indexOf(panel));
      }}
    >
      <div className="overflow-x-auto">
        <div
          role="tablist"
          aria-label={etiqueta}
          className="tabs tabs-lift relative z-1 min-w-max flex-nowrap"
        >
          {secciones.map((s, i) => {
            const marca = marcas.split(",")[i];
            return (
              <button
                key={s.etiqueta}
                type="button"
                role="tab"
                id={`${id}-${i}`}
                aria-selected={i === activa}
                aria-controls={`${id}-${i}-panel`}
                tabIndex={i === activa ? 0 : -1}
                onClick={() => elegir(i)}
                onKeyDown={alPresionar}
                className="tab gap-1.5 font-semibold text-base-content/70 aria-selected:text-primary"
              >
                {s.etiqueta}
                {marca === "falta" && (
                  <>
                    <Obligatorio />
                    <span className="sr-only">
                      , faltan campos obligatorios
                    </span>
                  </>
                )}
                {marca === "error" && (
                  <Insignia color="error">Revisar</Insignia>
                )}
              </button>
            );
          })}
        </div>
      </div>
      <ViewTransition update="fundido" default="none">
        <div>
          {secciones.map((s, i) => (
            <div
              key={s.etiqueta}
              role="tabpanel"
              id={`${id}-${i}-panel`}
              aria-labelledby={`${id}-${i}`}
              hidden={i !== activa}
              className="tarjeta -mt-px rounded-ss-none px-6 pt-4 pb-6"
            >
              {s.contenido}
            </div>
          ))}
        </div>
      </ViewTransition>
      <ViewTransition update="fundido" default="none">
        <div className="mt-4 flex flex-wrap items-center justify-end gap-3">
          {siguiente && (
            <Boton
              variante="contorno"
              className="mr-auto"
              onClick={() => elegir(activa + 1, "label")}
            >
              Siguiente: {siguiente.etiqueta}
            </Boton>
          )}
          {children}
        </div>
      </ViewTransition>
    </div>
  );
}
