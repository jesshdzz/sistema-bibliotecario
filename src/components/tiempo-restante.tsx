"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { laHora, textoQuedan } from "@/lib/biblioteca";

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

/** Segundos desde los que apremia. */
const APURA = 300;

export function Quedan({ limite, ahora }: { limite: string; ahora: string }) {
  const falta = useFalta(limite, ahora);
  return (
    <span className={falta < APURA ? "font-semibold text-warning" : undefined}>
      {textoQuedan(falta)}
    </span>
  );
}

const minSeg = (s: number) =>
  `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Para la persona: hasta qué hora puede recoger, que siempre se lee, y la cuenta regresiva. */
export function CuentaRegresiva({
  limite,
  ahora,
  ventana,
  uno,
}: {
  limite: string;
  ahora: string;
  /** Minutos que tuvo para recogerlos: el largo de la barra. */
  ventana: number;
  /** Es un solo libro. */
  uno: boolean;
}) {
  const falta = useFalta(limite, ahora);
  const apura = falta < APURA;
  const [articulo, ...hora] = laHora(limite).split(" ");
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
        <p>
          <span className="block text-sm text-base-content/70">
            {uno ? "Recógelo" : "Recógelos"} antes de {articulo}
          </span>{" "}
          <span className="text-3xl leading-tight font-semibold">
            {hora.join(" ")}
          </span>
        </p>
        <p
          role="timer"
          className={`text-xl font-semibold tabular-nums ${apura ? "text-warning" : ""}`}
        >
          Quedan {minSeg(falta)}
        </p>
      </div>
      <div
        aria-hidden="true"
        className="mt-3 h-2 overflow-hidden rounded-full bg-base-300"
      >
        <div
          className={`h-full origin-left transition-[scale,background-color] duration-1000 ease-linear ${apura ? "bg-warning" : "bg-primary"}`}
          style={{ scale: `${Math.min(1, falta / (ventana * 60))} 1` }}
        />
      </div>
      <p className="sr-only" aria-live="polite">
        {apura && falta > 0
          ? `Quedan menos de 5 minutos para recoger ${uno ? "tu libro" : "tus libros"}.`
          : ""}
      </p>
    </div>
  );
}
