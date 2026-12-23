"use client";

import { useEffect, useState } from "react";
import { revisarNumeros } from "@/app/admin/catalogo/acciones";
import type { Revision } from "@/lib/catalogo";
import { useEstadoFormulario } from "./formulario-accion";

/** Pregunta al servidor si esos números están libres cuando se dejan de teclear. Quien decide es el guardado. */
export function useRevision(
  tipo: "ficha" | "utm",
  valores: string[],
  ejemplarId?: string,
): (Revision | undefined)[] {
  const [ultima, setUltima] = useState<{
    valores: string[];
    revisiones: (Revision | undefined)[];
  }>();
  // Solo llevan dígitos: la coma no se confunde con ellos.
  const lista = valores.join();
  useEffect(() => {
    if (!/\d/.test(lista)) return;
    let vigente = true;
    const espera = setTimeout(async () => {
      const preguntados = lista.split(",");
      // Sin conexión no se dice nada: el guardado lo comprueba de todos modos.
      const revisiones = await revisarNumeros(
        tipo,
        preguntados,
        ejemplarId,
      ).catch(() => undefined);
      if (vigente && revisiones)
        setUltima({ valores: preguntados, revisiones });
    }, 400);
    return () => {
      vigente = false;
      clearTimeout(espera);
    };
  }, [tipo, lista, ejemplarId]);
  // Mientras llega la respuesta, cada campo sin cambios conserva la suya.
  return valores.map((v, i) =>
    ultima?.valores[i] === v ? ultima.revisiones[i] : undefined,
  );
}

/** Si el número está libre, ocupado o pide confirmar algo. Si el guardado ya marcó el campo, manda su error. */
export function RevisionNumero({
  nombre,
  revision,
}: {
  nombre: string;
  revision?: Revision;
}) {
  const rechazado = useEstadoFormulario().errores[nombre];
  return (
    <span aria-live="polite" className="block text-sm">
      {!revision || rechazado ? null : revision.error ? (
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
