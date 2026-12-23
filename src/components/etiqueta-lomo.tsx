import { ViewTransition } from "react";
import { Resaltado } from "./resaltado";

const VIAJE = { adelante: "mueve", atras: "mueve", default: "none" };

export function EtiquetaLomo({
  signatura,
  patron,
  titulo,
}: {
  signatura: string;
  titulo?: string;
  patron?: RegExp | null;
}) {
  const lomo = (
    <p
      role="img"
      aria-label={`Signatura ${signatura}`}
      className="w-20 shrink-0 self-start rounded-selector border border-base-300 border-t-4 border-t-primary bg-base-200 px-1.5 py-2 text-center font-mono text-[13px] font-medium leading-snug whitespace-pre-line"
    >
      <Resaltado texto={signatura.replace(/\s+/g, "\n")} patron={patron} />
    </p>
  );
  return titulo ? (
    <ViewTransition name={`lomo-${titulo}`} share={VIAJE} default="none">
      {lomo}
    </ViewTransition>
  ) : (
    lomo
  );
}
