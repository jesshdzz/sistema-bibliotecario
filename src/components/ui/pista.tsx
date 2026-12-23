"use client";

import { useId, useRef } from "react";

/**
 * Tooltip de un control: sale al pasar el cursor, al enfocarlo con el teclado o, si no hace nada, al tocarlo.
 * El control es el primer hijo y lleva `aria-describedby={id}`. En `Boton` basta con `pista` o `bloqueo`.
 */
export function Pista({
  id,
  texto,
  children,
}: {
  /** Se omite si la pista solo repite el nombre del control. */
  id?: string;
  texto: string;
  children: React.ReactNode;
}) {
  const globo = useRef<HTMLSpanElement>(null);
  const ver = (abierta: boolean) => globo.current?.togglePopover(abierta);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: agrupa control y pista, para que el cursor pueda pasar de uno a otra
    // biome-ignore lint/a11y/useKeyWithClickEvents: con teclado sale al enfocar
    <span
      className="con-pista"
      // El dedo no «sale» del control como el cursor: al tocar, la abre el clic y la cierra tocar fuera.
      onPointerEnter={(e) => e.pointerType === "mouse" && ver(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && ver(false)}
      onFocus={(e) => e.target.matches(":focus-visible") && ver(true)}
      onBlur={() => ver(false)}
      onClick={(e) => {
        const control = (e.target as Element).closest("a, button");
        const bloqueado = control?.ariaDisabled === "true";
        if (bloqueado) e.preventDefault();
        ver(!control || bloqueado);
      }}
    >
      {children}
      {/* popover="auto": Escape y tocar fuera la cierran. */}
      <span ref={globo} id={id} role="tooltip" popover="auto" className="pista">
        {texto}
      </span>
    </span>
  );
}

/** Texto o insignia con pista. Recibe el foco: que no lo lleve lo que se repite en cada fila de una tabla. */
export function ConPista({
  texto,
  children,
}: {
  texto: string;
  children: React.ReactNode;
}) {
  const id = useId();
  return (
    <Pista id={id} texto={texto}>
      <span
        // biome-ignore lint/a11y/noNoninteractiveTabindex: sin foco, con teclado no se podría leer la pista
        tabIndex={0}
        aria-describedby={id}
        className="cursor-help rounded-selector underline decoration-dotted underline-offset-4"
      >
        {children}
      </span>
    </Pista>
  );
}
