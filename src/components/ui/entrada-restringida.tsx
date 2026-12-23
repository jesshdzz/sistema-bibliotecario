"use client";

import type { ComponentProps } from "react";
import { type Admite, limpiar } from "@/lib/formatos";
import { Entrada } from "./campo";

function quitarLoQueNoVa(campo: HTMLInputElement, tipo: Admite) {
  const limpio = limpiar(tipo, campo.value);
  if (limpio === campo.value) return;
  const antes = campo.value.slice(0, campo.selectionStart ?? undefined);
  const cursor = limpiar(tipo, antes).length;
  campo.value = limpio;
  campo.setSelectionRange(cursor, cursor);
}

/** `Entrada` que descarta, al escribir o pegar, los caracteres que no van en el campo. El servidor valida aparte. */
export function EntradaRestringida({
  admite,
  ...props
}: ComponentProps<typeof Entrada> & { admite: Admite }) {
  const deNumero = props.type === "number";
  return (
    <Entrada
      inputMode={admite === "digitos" ? "numeric" : undefined}
      {...props}
      // `type="number"` deja escribir «e», signos y punto, y no permite leerlos después: se detienen antes.
      onBeforeInput={(e) => {
        const texto = (e as unknown as { data: string | null }).data ?? "";
        if (deNumero && limpiar(admite, texto) !== texto) e.preventDefault();
      }}
      onInput={(e) => {
        // A medio acento (´ y luego a) el texto aún no es definitivo.
        if (!deNumero && !(e.nativeEvent as InputEvent).isComposing)
          quitarLoQueNoVa(e.currentTarget, admite);
      }}
      onCompositionEnd={(e) => {
        if (!deNumero) quitarLoQueNoVa(e.currentTarget, admite);
      }}
    />
  );
}
