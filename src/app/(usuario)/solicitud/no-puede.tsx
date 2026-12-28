import { Alerta } from "@/components/ui/alerta";
import { Boton } from "@/components/ui/boton";
import type { situacion } from "@/lib/solicitudes";

/** Por qué no puede solicitar y, si ya tiene algo, a dónde ir a verlo. */
export function NoPuede({
  bloqueo,
  vivo,
}: Pick<Awaited<ReturnType<typeof situacion>>, "bloqueo" | "vivo">) {
  return (
    <div className="max-w-xl space-y-3">
      <Alerta tono="warning">{bloqueo}</Alerta>
      {vivo && (
        <Boton href="/perfil" variante="contorno" className="max-sm:w-full">
          {vivo.estado === "pre_prestamo"
            ? "Ver o cancelar mi solicitud"
            : "Ver mi préstamo"}
        </Boton>
      )}
    </div>
  );
}
