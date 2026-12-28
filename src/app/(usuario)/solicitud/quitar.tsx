"use client";

import { useTransition } from "react";
import { Boton } from "@/components/ui/boton";
import { quitar } from "./acciones";

export function QuitarLibro({
  clave,
  nombre,
}: {
  clave: string;
  nombre: string;
}) {
  const [quitando, iniciar] = useTransition();
  return (
    <Boton
      variante="texto"
      color="error"
      tamano="sm"
      className="-mr-2"
      aria-label={`Quitar ${nombre}`}
      ocupado={quitando ? "Quitando…" : undefined}
      onClick={() =>
        iniciar(async () => {
          await quitar([clave]);
        })
      }
    >
      Quitar
    </Boton>
  );
}
