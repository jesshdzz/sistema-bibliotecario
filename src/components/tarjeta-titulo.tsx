import Link from "next/link";
import { cita } from "@/lib/biblioteca";
import type { FilaTitulo } from "@/lib/busqueda";
import { EtiquetaLomo } from "./etiqueta-lomo";
import { Coincidencias, Resaltado } from "./resaltado";

/** Punto de color + texto; el texto basta para entender el estado sin el color. */
export function Disponibilidad({
  libres,
  total,
}: {
  libres: number;
  total: number;
}) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className={`size-2 rounded-full ${libres ? "bg-accent" : "bg-error"}`}
      />
      {libres
        ? `${libres} ${libres === 1 ? "disponible" : "disponibles"} de ${total}`
        : "Sin ejemplares disponibles"}
    </span>
  );
}

/** Registro de catálogo: etiqueta de lomo a la izquierda y cita bibliográfica a la derecha. */
export function TarjetaTitulo({
  titulo: t,
  patron,
}: {
  titulo: FilaTitulo;
  /** Lo buscado, para resaltarlo. */
  patron?: RegExp | null;
}) {
  return (
    <article className="tarjeta flex gap-4 p-4">
      {t.clasificacionLcc && (
        <EtiquetaLomo signatura={t.clasificacionLcc} patron={patron} />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h3 className="text-lg font-semibold leading-snug wrap-anywhere">
          <Link href={`/catalogo/${t.id}`} className="link link-hover">
            <Resaltado texto={t.titulo} patron={patron} />
          </Link>
        </h3>
        <p className="text-sm text-base-content/70 wrap-anywhere">
          <Resaltado texto={cita(t)} patron={patron} />
        </p>
        <Coincidencias titulo={t} patron={patron} />
        <p className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 pt-2 text-sm">
          <Disponibilidad libres={t.disponibles} total={t.ejemplares} />
          <span className="text-base-content/70">
            {t.categoria}
            {t.soloSala && " · solo en la biblioteca"}
          </span>
        </p>
      </div>
    </article>
  );
}
