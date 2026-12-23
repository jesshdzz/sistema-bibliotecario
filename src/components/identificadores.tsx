import { Resaltado } from "@/components/resaltado";
import { Mono } from "@/components/ui/tabla";

/** Número de ficha y UTM de los ejemplares vigentes, para cotejar el libro de un vistazo. Solo para el personal (Q16). */
export function Identificadores({
  ficha,
  utms,
  patron,
}: {
  ficha: number;
  utms: string[];
  patron?: RegExp | null;
}) {
  return (
    // Con alto máximo: hay títulos con más de cien ejemplares.
    <div className="flex max-h-24 flex-wrap items-baseline gap-x-4 gap-y-1 overflow-y-auto text-sm">
      <span>
        <span className="text-base-content/70">Ficha</span>{" "}
        <Mono>
          <Resaltado texto={String(ficha)} patron={patron} />
        </Mono>
      </span>
      <span className="flex flex-wrap items-baseline gap-x-2">
        <span className="text-base-content/70">UTM</span>
        {utms.length > 0
          ? utms.map((utm) => (
              <Mono key={utm}>
                <Resaltado texto={utm} patron={patron} />
              </Mono>
            ))
          : "Sin ejemplares"}
      </span>
    </div>
  );
}
