"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { textoQuedan } from "@/lib/biblioteca";

export function useFalta(limite: string, ahora: string) {
  const router = useRouter();
  const total = Date.parse(limite) - Date.parse(ahora);
  const [falta, setFalta] = useState(total);
  useEffect(() => {
    const fin = Date.now() + total;
    const contar = () => setFalta(fin - Date.now());
    const alVolver = () => {
      contar();
      if (!document.hidden && fin < Date.now()) router.refresh();
    };
    contar();
    const reloj = setInterval(contar, 1000);
    const alLlegar = setTimeout(
      () => router.refresh(),
      Math.max(0, total) + 1000,
    );
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      clearInterval(reloj);
      clearTimeout(alLlegar);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [total, router]);
  return Math.max(0, Math.ceil(falta / 1000));
}

export function Quedan({ limite, ahora }: { limite: string; ahora: string }) {
  const falta = useFalta(limite, ahora);
  return (
    <span className={falta < 300 ? "font-semibold text-warning" : undefined}>
      {textoQuedan(falta)}
    </span>
  );
}
