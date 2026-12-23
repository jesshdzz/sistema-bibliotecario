"use client";

import { type ComponentProps, useState } from "react";

/**
 * Campo de contraseña con un botón para mostrarla u ocultarla. Va dentro de `Campo`;
 * `aria-label` repite su etiqueta para que el nombre no incluya el del botón.
 */
export function EntradaContrasena({
  className = "w-full",
  ...props
}: Omit<ComponentProps<"input">, "type"> & { "aria-label": string }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className={`input ${className}`}>
      {/* Visible como texto, que el teclado y el corrector no la toquen ni la envíen fuera. */}
      <input
        {...props}
        type={visible ? "text" : "password"}
        spellCheck={false}
        autoCapitalize="none"
        autoCorrect="off"
      />
      {/* Etiqueta fija: el estado lo anuncia `aria-pressed`. */}
      <button
        type="button"
        className="btn btn-ghost btn-sm btn-square -me-2"
        onClick={() => setVisible((v) => !v)}
        aria-label="Mostrar contraseña"
        aria-pressed={visible}
        title="Mostrar contraseña"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="size-5 opacity-70"
          aria-hidden="true"
        >
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
          <circle cx="12" cy="12" r="3" />
          {visible && <path d="M4 4l16 16" />}
        </svg>
      </button>
    </div>
  );
}
