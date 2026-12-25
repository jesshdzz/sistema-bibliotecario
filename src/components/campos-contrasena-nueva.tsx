"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Campo } from "@/components/ui/campo";
import { EntradaContrasena } from "@/components/ui/entrada-contrasena";
import {
  CONTRASENA,
  errorContrasena,
  REGLAS_CONTRASENA,
} from "@/lib/contrasena";

/**
 * Contraseña nueva (`password`) y su confirmación (`confirmar`), con las reglas
 * y la coincidencia marcadas conforme se escribe.
 */
export function CamposContrasenaNueva() {
  const [contrasena, setContrasena] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const confirmar = useRef<HTMLInputElement>(null);
  const idReglas = useId();
  const idCoincidencia = useId();
  const coinciden = confirmacion !== "" && confirmacion === contrasena;

  // El navegador no deja enviar el formulario hasta que coincidan; se recalcula
  // también al cambiar la contraseña.
  useEffect(() => {
    confirmar.current?.setCustomValidity(
      confirmacion === contrasena ? "" : "Las contraseñas no coinciden.",
    );
  }, [contrasena, confirmacion]);

  // Sin `maxLength`: el navegador recortaría sin avisar lo que se pega; el máximo lo revisa `errorContrasena`.
  const comun = {
    required: true,
    minLength: CONTRASENA.min,
    autoComplete: "new-password",
  };

  return (
    <>
      <Campo etiqueta="Contraseña">
        <EntradaContrasena
          {...comun}
          name="password"
          aria-label="Contraseña"
          aria-describedby={idReglas}
          value={contrasena}
          onChange={(e) => {
            setContrasena(e.target.value);
            // El navegador no deja enviar el formulario hasta que cumpla todas.
            e.target.setCustomValidity(errorContrasena(e.target.value) ?? "");
          }}
        />
      </Campo>
      {/* Las listas van fuera del <label> para no formar parte del nombre del campo. */}
      <ul id={idReglas} aria-live="polite" className="text-sm space-y-0.5">
        {REGLAS_CONTRASENA.map((regla) => (
          <Indicador
            key={regla.texto}
            texto={regla.texto}
            cumple={regla.cumple(contrasena)}
          />
        ))}
      </ul>

      <Campo etiqueta="Confirmar contraseña">
        <EntradaContrasena
          {...comun}
          ref={confirmar}
          name="confirmar"
          aria-label="Confirmar contraseña"
          aria-describedby={idCoincidencia}
          value={confirmacion}
          onChange={(e) => setConfirmacion(e.target.value)}
        />
      </Campo>
      <ul id={idCoincidencia} aria-live="polite" className="text-sm">
        <Indicador texto="Coincide con la contraseña" cumple={coinciden} />
      </ul>
    </>
  );
}

function Indicador({ texto, cumple }: { texto: string; cumple: boolean }) {
  return (
    <li
      className={`flex items-center gap-2 transition-colors ${cumple ? "text-success" : "text-base-content/70"}`}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="size-4 shrink-0"
        aria-hidden="true"
      >
        {cumple ? (
          <path d="M5 12.5l4.5 4.5L19 7.5" pathLength={1} className="dibuja" />
        ) : (
          <circle cx="12" cy="12" r="7" />
        )}
      </svg>
      <span>
        {texto}
        <span className="sr-only">{cumple ? ": cumple" : ": falta"}</span>
      </span>
    </li>
  );
}
