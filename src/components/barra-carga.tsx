"use client";

import { startTransition, useEffect, useOptimistic } from "react";

export const NAVEGAR = "biblioteca:navegar";

export function BarraCarga() {
  const [cargando, setCargando] = useOptimistic(false);
  useEffect(() => {
    const alNavegar = () => startTransition(() => setCargando(true));
    window.addEventListener(NAVEGAR, alNavegar);
    return () => window.removeEventListener(NAVEGAR, alNavegar);
  }, [setCargando]);
  useEffect(() => {
    if (!cargando) document.documentElement.dataset.sentido = "";
  }, [cargando]);
  return (
    cargando && (
      <div
        role="progressbar"
        aria-label="Cargando página"
        className="barra-carga fixed inset-x-0 top-0 z-50 h-1 overflow-hidden bg-neutral"
      />
    )
  );
}
