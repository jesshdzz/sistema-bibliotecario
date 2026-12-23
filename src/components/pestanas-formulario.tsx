"use client";

import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { irAlCampo, useEstadoFormulario } from "@/components/formulario-accion";
import { Boton } from "@/components/ui/boton";
import { Obligatorio, requeridosLlenos } from "@/components/ui/campo";
import { Insignia } from "@/components/ui/insignia";

type Seccion = {
  etiqueta: string;
  /** `name` de sus filas repetibles: si se exigen y no hay ninguna fila, el campo no existe todavía. */
  grupos?: string[];
  contenido: React.ReactNode;
};

const TECLAS: Record<string, (i: number, total: number) => number> = {
  ArrowRight: (i, total) => (i + 1) % total,
  ArrowLeft: (i, total) => (i - 1 + total) % total,
  Home: () => 0,
  End: (_, total) => total - 1,
};

/** Secciones de un `FormularioAccion` en pestañas. Las ocultas siguen montadas: se envían y se validan igual. */
export function PestanasFormulario({
  etiqueta,
  secciones,
  children,
}: {
  /** Nombre del conjunto para lectores de pantalla. */
  etiqueta: string;
  secciones: Seccion[];
  /** Botones del formulario; quedan junto a «Siguiente». */
  children: React.ReactNode;
}) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const { estado, obligatorios } = useEstadoFormulario();
  const [activa, setActiva] = useState(0);
  // Un texto y no una lista: así React nota si nada cambió y no vuelve a dibujar.
  const [marcas, setMarcas] = useState("");
  // Lo que debe recibir el foco al abrir la pestaña.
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
  // En cada render: agregar o quitar una fila, o un error corregido, también cambian las marcas.
  useEffect(revisar);

  const abrir = (i: number, foco?: string) => {
    destino.current = foco;
    setActiva(i);
  };

  // Si el servidor rechazó algo de una pestaña oculta, se abre la primera que tenga un error.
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
    abrir(i);
    document.getElementById(`${id}-${i}`)?.focus();
  };

  const siguiente = secciones[activa + 1];
  return (
    <div
      ref={ref}
      onInput={revisar}
      // El navegador no puede señalar un campo oculto: se abre su pestaña antes de que lo intente.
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
                onClick={() => abrir(i)}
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
      <div className="mt-4 flex flex-wrap items-center justify-end gap-3">
        {siguiente && (
          <Boton
            variante="contorno"
            className="mr-auto"
            onClick={() => abrir(activa + 1, "label")}
          >
            Siguiente: {siguiente.etiqueta}
          </Boton>
        )}
        {children}
      </div>
    </div>
  );
}
