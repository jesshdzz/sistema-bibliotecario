"use client";

import { useId, useRef } from "react";

/** Lo que dibuja `Boton` con `bloqueo`: no hace nada y dice por qué al pasar el cursor, enfocarlo o tocarlo. */
export function BotonBloqueado({
  motivo,
  className,
  children,
}: {
  motivo: string;
  className: string;
  children: React.ReactNode;
}) {
  const id = useId();
  const pista = useRef<HTMLSpanElement>(null);
  const ver = (abierta: boolean) => pista.current?.togglePopover(abierta);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: agrupa botón y pista, para que el cursor pueda pasar de uno a otra
    <span
      className="contents [anchor-scope:--bloqueado]"
      // El dedo no «sale» del botón como el cursor: al tocar, la abre el clic y la cierra tocar fuera.
      onPointerEnter={(e) => e.pointerType === "mouse" && ver(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && ver(false)}
      onFocus={() => ver(true)}
      onBlur={() => ver(false)}
    >
      <button
        // submit y no button: así Enter en un campo llega aquí y tampoco envía el formulario.
        type="submit"
        // aria-disabled y no disabled: con disabled no recibiría el foco.
        aria-disabled
        aria-describedby={id}
        className={`${className} [anchor-name:--bloqueado]`}
        onClick={(e) => {
          e.preventDefault();
          ver(true);
        }}
      >
        {children}
      </button>
      {/* popover="auto": Escape y tocar fuera la cierran. */}
      <span ref={pista} id={id} role="tooltip" popover="auto" className="pista">
        {motivo}
      </span>
    </span>
  );
}
