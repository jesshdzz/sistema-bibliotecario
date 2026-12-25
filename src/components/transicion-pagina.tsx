"use client";

import { usePathname } from "next/navigation";
import { ViewTransition } from "react";

// shortcut: getters y no `transitionTypes`, que React 19.3 pierde si Next difiere contenido; volver a ellos cuando lo corrijan.
const sentido = () =>
  typeof document === "undefined"
    ? undefined
    : document.documentElement.dataset.sentido;
const PAGINA = {
  get default() {
    return sentido() || "fundido";
  },
};
const VIAJE = {
  get default() {
    return sentido() ? "mueve" : "none";
  },
};

export function TransicionPagina({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition
      key={usePathname()}
      enter={PAGINA}
      exit={PAGINA}
      default="none"
    >
      {children}
    </ViewTransition>
  );
}

export function Viaje({
  nombre,
  children,
}: {
  nombre: string;
  children: React.ReactNode;
}) {
  return (
    <ViewTransition name={nombre} share={VIAJE} default="none">
      {children}
    </ViewTransition>
  );
}
