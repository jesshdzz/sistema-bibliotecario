"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const CADA = 60_000;

export function ActualizarSolo() {
  const router = useRouter();
  useEffect(() => {
    const actualizar = () => {
      if (!document.hidden) router.refresh();
    };
    const reloj = setInterval(actualizar, CADA);
    document.addEventListener("visibilitychange", actualizar);
    return () => {
      clearInterval(reloj);
      document.removeEventListener("visibilitychange", actualizar);
    };
  }, [router]);
  return null;
}
