"use client";

import { useRef, useState } from "react";
import { useEstadoFormulario } from "@/components/formulario-accion";
import { Boton } from "@/components/ui/boton";

export function useFilas<T>(inicial: T[]) {
  const siguiente = useRef(inicial.length);
  const [filas, setFilas] = useState(() =>
    inicial.map((valor, key) => ({ key, valor })),
  );
  return {
    filas,
    agregar: (valor: T) =>
      setFilas((f) => [...f, { key: siguiente.current++, valor }]),
    quitar: (key: number) => setFilas((f) => f.filter((x) => x.key !== key)),
  };
}

export function Quitar({
  grupo,
  onClick,
  className = "mt-12",
}: {
  grupo: string;
  onClick: () => void;
  className?: string;
}) {
  const { corregir } = useEstadoFormulario();
  return (
    <Boton
      variante="texto"
      color="error"
      tamano="xs"
      className={className}
      onClick={() => {
        corregir(grupo);
        onClick();
      }}
    >
      Quitar
    </Boton>
  );
}
