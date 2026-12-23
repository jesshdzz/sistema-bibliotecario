"use client";

import { usePathname } from "next/navigation";
import { ViewTransition } from "react";

const SENTIDOS = {
  adelante: "adelante",
  atras: "atras",
  default: "fundido",
};

export function TransicionPagina({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition
      key={usePathname()}
      enter={SENTIDOS}
      exit={SENTIDOS}
      default="none"
    >
      {children}
    </ViewTransition>
  );
}
