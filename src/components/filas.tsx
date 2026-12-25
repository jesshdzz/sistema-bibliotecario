"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { useEstadoFormulario } from "@/components/formulario-accion";
import { Boton } from "@/components/ui/boton";

export function useFilas<T>(inicial: T[]) {
  const siguiente = useRef(inicial.length);
  const [filas, setFilas] = useState(() =>
    inicial.map((valor, key) => ({ key, valor, nueva: false })),
  );
  return {
    filas,
    agregar: (valor: T) =>
      setFilas((f) => [...f, { key: siguiente.current++, valor, nueva: true }]),
    quitar: (key: number) => setFilas((f) => f.filter((x) => x.key !== key)),
  };
}

async function desplegar(fila: HTMLElement, abrir: boolean) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const cuadros = [
    { height: "0px", opacity: 0, overflow: "clip" },
    { height: `${fila.offsetHeight}px`, opacity: 1, overflow: "clip" },
  ];
  await fila.animate(abrir ? cuadros : cuadros.reverse(), {
    duration: abrir ? 240 : 180,
    easing: "cubic-bezier(0.2, 0, 0, 1)",
    // Cerrada, hasta que React la quite.
    fill: abrir ? "none" : "forwards",
  }).finished;
}

export function Fila({
  grupo,
  nueva,
  alQuitar,
  children,
}: {
  grupo: string;
  nueva: boolean;
  alQuitar: () => void;
  children: React.ReactNode;
}) {
  const { corregir } = useEstadoFormulario();
  const caja = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (nueva && caja.current) desplegar(caja.current, true);
  }, [nueva]);

  const quitar = async () => {
    corregir(grupo);
    if (caja.current) {
      for (const c of caja.current.querySelectorAll("input")) c.disabled = true;
      await desplegar(caja.current, false);
    }
    alQuitar();
  };

  return (
    <div ref={caja} className="flex flex-wrap items-start gap-x-4">
      {children}
      <Boton
        variante="texto"
        color="error"
        tamano="xs"
        className="mt-12"
        onClick={quitar}
      >
        Quitar
      </Boton>
    </div>
  );
}
