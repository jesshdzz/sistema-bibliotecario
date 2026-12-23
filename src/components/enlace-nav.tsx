"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Indicador } from "@/components/ui/movimiento";

export function EnlaceNav({
  href,
  exacto = false,
  className,
  indicador,
  children,
}: {
  href: string;
  exacto?: boolean;
  className?: string;
  /** Raya que se desliza hasta el enlace activo; pide `relative` en `className`. */
  indicador?: React.ComponentProps<typeof Indicador>;
  children: React.ReactNode;
}) {
  const ruta = usePathname();
  const activa = exacto ? ruta === href : ruta.startsWith(href);
  return (
    <Link
      href={href}
      aria-current={activa ? "page" : undefined}
      className={className}
    >
      {children}
      {activa && indicador && <Indicador {...indicador} />}
    </Link>
  );
}
