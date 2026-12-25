"use client";

import { useRef, useState } from "react";
import { CampoAccion } from "@/components/formulario-accion";
import type { Disponibles } from "@/lib/numeracion";
import { EntradaNumero, escribirNumero } from "./entrada-numero";
import { RevisionNumero, useRevision } from "./revision-numero";

/** Orificio de la varilla del cajón: distingue una ficha de una etiqueta. */
const Orificio = ({ className = "" }: { className?: string }) => (
  <span
    aria-hidden="true"
    className={`pointer-events-none absolute inset-s-1/2 bottom-1.5 size-1.75 -translate-x-1/2 rounded-full border border-base-content/40 bg-base-200 ${className}`}
  />
);

/** Ficha del título nuevo: la que sigue o, tomada de las tarjetas o escrita, una que quedó vacía. */
export function CampoFicha({
  disponibles: { siguiente, libres },
}: {
  disponibles: Disponibles;
}) {
  const caja = useRef<HTMLDivElement>(null);
  const [valor, setValor] = useState("");
  const [revision] = useRevision("ficha", [valor]);
  const campo = () => caja.current?.querySelector("input");
  const poner = (n: string, desde?: Element) => {
    const c = campo();
    if (c) escribirNumero(c, n, desde);
  };
  const automatica = !valor || valor === String(siguiente);
  const vacia = libres.some((x) => String(x.numero) === valor);
  return (
    <div
      ref={caja}
      onInput={() => setValor(campo()?.value ?? "")}
      className="mb-2"
    >
      <div className="flex flex-wrap items-start gap-x-3">
        <CampoAccion nombre="numeroFicha" etiqueta="Número de ficha">
          <div className="relative">
            <EntradaNumero
              aspecto="campo-ficha"
              name="numeroFicha"
              aria-label="Número de ficha"
              placeholder={String(siguiente)}
              className="w-44"
            />
            {!valor && (
              <span className="pointer-events-none absolute inset-e-3 top-3 z-1 text-sm leading-none text-primary-content">
                la que sigue
              </span>
            )}
            <Orificio className="z-1" />
          </div>
        </CampoAccion>
        {libres.length > 0 && (
          <ul
            aria-label="Fichas vacías"
            className="flex max-h-48 flex-wrap gap-2 overflow-y-auto pt-1 sm:mt-9 sm:flex-1"
          >
            {libres.map(({ numero }) => {
              const n = String(numero);
              const elegida = n === valor;
              return (
                <li key={n}>
                  <button
                    type="button"
                    aria-pressed={elegida}
                    onClick={(e) => poner(elegida ? "" : n, e.currentTarget)}
                    className="relative block h-14.5 w-19 cursor-pointer rounded-[3px] border border-base-content/25 bg-base-100 pt-3 text-center align-top font-mono text-[13px] leading-none font-medium hover:bg-neutral hover:text-neutral-content aria-pressed:border-dashed aria-pressed:bg-base-200 aria-pressed:text-base-content/60"
                  >
                    <span className="absolute inset-x-0 top-3">{n}</span>
                    <Orificio />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <RevisionNumero nombre="numeroFicha" revision={revision} />
      <p className="mt-1 text-sm text-base-content/70">
        {automatica
          ? `El título tomará la siguiente ficha al guardar.${libres.length ? " Las demás quedaron vacías y se pueden volver a usar." : ""}`
          : revision && revision !== "revisando" && !revision.error
            ? `El título llevará la ficha ${valor}${vacia ? ", que estaba vacía" : ""}. Después de guardar no se puede cambiar.`
            : "Después de guardar, la ficha no se puede cambiar."}
      </p>
    </div>
  );
}
