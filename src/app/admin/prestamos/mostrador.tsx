"use client";

import { useEffect, useRef } from "react";
import { useEstadoFormulario } from "@/components/formulario-accion";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { EntradaRestringida } from "@/components/ui/entrada-restringida";
import { leerUtm } from "@/lib/formatos";

export const volverAlEscaneo = () =>
  document.querySelector<HTMLInputElement>("[data-escaneo]")?.focus();

/**
 * Pantalla que se usa con un lector de códigos, que escribe como un teclado y termina con Enter. Ese Enter
 * solo sirve en el campo de escaneo: en los demás controles no hace nada, tampoco en los botones, que se
 * activan con clic o con la barra espaciadora. Después de marcar una opción, el cursor vuelve a ese campo.
 */
export function Mostrador({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const caja = ref.current;
    const alTeclear = (e: KeyboardEvent) => {
      if (
        e.key === "Enter" &&
        !(e.target as Element).closest("a[href], [data-escaneo]")
      )
        e.preventDefault();
    };
    const alMarcar = (e: Event) => {
      if (["radio", "checkbox"].includes((e.target as HTMLInputElement).type))
        volverAlEscaneo();
    };
    caja?.addEventListener("keydown", alTeclear);
    caja?.addEventListener("change", alMarcar);
    return () => {
      caja?.removeEventListener("keydown", alTeclear);
      caja?.removeEventListener("change", alMarcar);
    };
  }, []);
  return (
    <div ref={ref} className="space-y-8">
      {children}
    </div>
  );
}

export function CampoEscaneo({
  boton,
  alEscanear,
}: {
  boton: string;
  alEscanear: (utm: string) => void;
}) {
  const campo = useRef<HTMLInputElement>(null);
  return (
    <form
      className="flex flex-wrap items-end gap-x-3 gap-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!campo.current) return;
        const utm = leerUtm(campo.current.value);
        campo.current.value = "";
        volverAlEscaneo();
        if (utm) alEscanear(utm);
      }}
    >
      <div className="min-w-0 grow basis-64">
        <Campo etiqueta="Código de barras del libro (UTM)">
          <EntradaRestringida
            ref={campo}
            admite="digitos"
            mono
            autoFocus
            autoComplete="off"
            data-escaneo
          />
        </Campo>
      </div>
      <div className="pb-1">
        <Boton type="submit" variante="contorno">
          {boton}
        </Boton>
      </div>
    </form>
  );
}

export function BotonMostrador({
  bloqueo,
  revisando = false,
  ocupado,
  grande = false,
  children,
}: {
  bloqueo?: string;
  revisando?: boolean;
  ocupado: string;
  grande?: boolean;
  children: React.ReactNode;
}) {
  const { estado, pending, bloqueo: incompleto } = useEstadoFormulario();
  useEffect(() => {
    if (estado?.errores?.form) volverAlEscaneo();
  }, [estado]);
  return (
    <Boton
      type="submit"
      tamano={grande ? "lg" : "md"}
      anchoCompleto={grande}
      ocupado={pending ? ocupado : revisando ? "Revisando…" : undefined}
      bloqueo={pending || revisando ? undefined : (bloqueo ?? incompleto)}
    >
      {children}
    </Boton>
  );
}
