"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

export function Desplegable({
  etiqueta,
  className = "",
  control = "flex h-10 cursor-pointer list-none items-center rounded-field border border-current/40 px-3 text-sm font-medium",
  children,
}: {
  etiqueta: React.ReactNode;
  className?: string;
  control?: string;
  children: React.ReactNode;
}) {
  const ruta = usePathname();
  const ref = useRef<HTMLDetailsElement>(null);

  // <details> no se cierra solo al tocar fuera. pointerdown y no click: iOS no manda click si lo tocado no es interactivo.
  useEffect(() => {
    const alTocar = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node))
        ref.current.open = false;
    };
    document.addEventListener("pointerdown", alTocar);
    return () => document.removeEventListener("pointerdown", alTocar);
  }, []);

  return (
    <details
      ref={ref}
      key={ruta}
      className={`menu-suave dropdown dropdown-end ${className}`}
    >
      <summary className={control}>{etiqueta}</summary>
      <div className="dropdown-content tarjeta z-30 mt-2 w-60 p-2 text-base-content shadow-lg">
        {children}
      </div>
    </details>
  );
}
