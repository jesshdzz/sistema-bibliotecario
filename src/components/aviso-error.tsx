"use client";

import { EtiquetaLomo } from "@/components/etiqueta-lomo";
import { Boton } from "@/components/ui/boton";

export type PropsError = { error: unknown; retry: () => void };

/** Contenido de las páginas de error, con el aspecto de la página 404. */
export function AvisoError({ error, retry }: PropsError) {
  // Es el mismo número que queda en el registro del servidor.
  const codigo = (error as { digest?: string } | null)?.digest;
  return (
    <div className="contenedor flex flex-1 items-center justify-center py-16">
      <div className="flex max-w-xl flex-col items-center gap-6 rounded-box border border-base-300 bg-base-100 p-8 text-center sm:p-12">
        <div>
          <EtiquetaLomo signatura="Z500 .E7 R4" />
        </div>
        <h1 className="text-3xl font-bold sm:text-4xl">
          No pudimos abrir esta página
        </h1>
        <div className="h-1 w-16 bg-primary" />
        <p className="max-w-[68ch] text-base-content/70">
          Falló algo en el sistema, no es por lo que hiciste. Espera un momento
          y vuelve a intentarlo.
        </p>
        {codigo && (
          <p className="text-sm text-base-content/70">
            Si sigue fallando, reporta este código:{" "}
            <span className="font-mono text-[13px] font-medium">{codigo}</span>
          </p>
        )}
        <div className="flex flex-wrap justify-center gap-3">
          <Boton onClick={retry}>Reintentar</Boton>
          <Boton href="/" variante="texto">
            Ir al inicio
          </Boton>
        </div>
      </div>
    </div>
  );
}
