"use client";

import { useEffect, useState } from "react";
import { revisarNumeros } from "@/app/admin/catalogo/acciones";
import type { Revision } from "@/lib/catalogo";
import { useEstadoFormulario } from "./formulario-accion";
import { Cargando } from "./ui/cargando";

export function useRevision(
  tipo: "ficha" | "utm",
  valores: string[],
  ejemplarId?: string,
): (Revision | "revisando" | undefined)[] {
  const [ultima, setUltima] = useState<{
    valores: string[];
    revisiones: (Revision | undefined)[];
  }>();
  const lista = valores.join();
  useEffect(() => {
    if (!/\d/.test(lista)) return;
    let vigente = true;
    const espera = setTimeout(async () => {
      const preguntados = lista.split(",");
      const revisiones = await revisarNumeros(
        tipo,
        preguntados,
        ejemplarId,
      ).catch(() => undefined);
      if (vigente)
        setUltima({ valores: preguntados, revisiones: revisiones ?? [] });
    }, 400);
    return () => {
      vigente = false;
      clearTimeout(espera);
    };
  }, [tipo, lista, ejemplarId]);
  return valores.map((v, i) =>
    ultima?.valores[i] === v
      ? ultima.revisiones[i]
      : v
        ? "revisando"
        : undefined,
  );
}

export function RevisionNumero({
  nombre,
  revision,
}: {
  nombre: string;
  revision?: Revision | "revisando";
}) {
  const rechazado = useEstadoFormulario().errores[nombre];
  return (
    <span aria-live="polite" className="block text-sm">
      {!revision || rechazado ? null : revision === "revisando" ? (
        <span aria-hidden="true" className="text-base-content/70">
          <Cargando /> Revisando…
        </span>
      ) : revision.error ? (
        <span className="text-error">{revision.error}</span>
      ) : revision.avisos.length ? (
        revision.avisos.map((a) => (
          <span key={a} className="block text-warning">
            {a}
          </span>
        ))
      ) : (
        <span className="text-success">Libre.</span>
      )}
    </span>
  );
}
