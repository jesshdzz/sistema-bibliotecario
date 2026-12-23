"use client";

import type { ComponentProps } from "react";
import { EntradaRestringida } from "@/components/ui/entrada-restringida";

/** La etiqueta va de donde se tomó a su campo. */
function volar(campo: HTMLElement, desde: Element) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const [a, b] = [desde.getBoundingClientRect(), campo.getBoundingClientRect()];
  const transform = `translate(${a.x - b.x}px, ${a.y - b.y}px) scale(${a.width / b.width}, ${a.height / b.height})`;
  campo.animate(
    [
      { transform, transformOrigin: "0 0" },
      { transform: "none", transformOrigin: "0 0" },
    ],
    { duration: 320, easing: "cubic-bezier(0.2, 0, 0, 1)" },
  );
}

/** Pone el número, o cualquier texto, como si se escribiera: así se enteran React y el formulario. */
export function escribirNumero(
  campo: HTMLInputElement,
  valor: string,
  desde?: Element,
) {
  if (desde) volar(campo.parentElement ?? campo, desde);
  Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value",
  )?.set?.call(campo, valor);
  campo.dispatchEvent(new Event("input", { bubbles: true }));
}

/**
 * Número de ficha o UTM. Vacío es el hueco de la etiqueta; con número, la etiqueta puesta, que se puede quitar.
 * Va dentro de `Campo`; `aria-label` repite su etiqueta para que el nombre no incluya el del botón.
 */
export function EntradaNumero({
  className = "w-full",
  aspecto = "campo-etiqueta",
  ...props
}: Omit<ComponentProps<typeof EntradaRestringida>, "admite"> & {
  "aria-label": string;
  aspecto?: "campo-etiqueta" | "campo-ficha";
}) {
  return (
    <div className={`relative z-1 ${className}`}>
      <EntradaRestringida
        placeholder=" "
        title="Solo dígitos, 9 como máximo"
        pattern="[0-9]{1,9}"
        {...props}
        admite="digitos"
        mono
        autoComplete="off"
        className={`peer w-full pe-10 ${aspecto}`}
      />
      <button
        type="button"
        aria-label={`Quitar ${props["aria-label"].toLowerCase()}`}
        className={`absolute inset-e-1 top-1/2 grid size-8 -translate-y-1/2 cursor-pointer place-items-center rounded-selector peer-placeholder-shown:hidden ${aspecto === "campo-ficha" ? "text-primary-content hover:bg-primary-content/15" : "hover:bg-base-300"}`}
        onClick={(e) => {
          e.preventDefault();
          const campo = e.currentTarget
            .previousElementSibling as HTMLInputElement;
          escribirNumero(campo, "");
          campo.focus();
        }}
      >
        <svg
          viewBox="0 0 12 12"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          className="size-3"
          aria-hidden="true"
        >
          <path d="m1.5 1.5 9 9m0-9-9 9" />
        </svg>
      </button>
    </div>
  );
}
