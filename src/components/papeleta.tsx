import { ActualizarSolo } from "@/components/actualizar-solo";
import { Material } from "@/components/tabla-prestamos";
import { CuentaRegresiva } from "@/components/tiempo-restante";
import { InsigniaEstado } from "@/components/ui/insignia-estado";
import { Dato } from "@/components/ui/pagina";
import { fechaHora, MODALIDADES, type Prestamo } from "@/lib/biblioteca";

/**
 * Resumen de un préstamo como papeleta de mostrador: folio, material y vencimiento o, si falta recogerlo, el
 * tiempo que queda.
 */
export function Papeleta({
  prestamo: p,
  ventana,
}: {
  prestamo: Prestamo;
  /** Minutos para recoger una solicitud. */
  ventana: number;
}) {
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <dl>
          <Dato etiqueta="Folio" mono>
            <span className="text-xl">{p.folio}</span>
          </Dato>
        </dl>
        <InsigniaEstado estado={p.estado} />
      </div>
      <div className="mt-4">
        <Material prestamo={p} />
      </div>
      {p.estado === "pre_prestamo" && p.limiteRecogida ? (
        <>
          <p className="mt-1 text-sm text-base-content/70">
            {MODALIDADES[p.modalidad]}
          </p>
          <div className="mt-4 border-t border-base-300 pt-4">
            <CuentaRegresiva
              limite={p.limiteRecogida}
              ahora={new Date().toISOString()}
              ventana={ventana}
              uno={p.titulos.length === 1}
            />
            <p className="mt-4">
              Di tu folio en el mostrador o muestra tu credencial.
            </p>
          </div>
          {/* La pueden entregar en ventanilla mientras la mira. */}
          <ActualizarSolo />
        </>
      ) : (
        <dl className="mt-4 grid grid-cols-2 gap-4 border-t border-base-300 pt-4">
          <Dato etiqueta="Modalidad">{MODALIDADES[p.modalidad]}</Dato>
          <Dato etiqueta="Vence" destacado>
            {fechaHora(p.venceEn)}
          </Dato>
        </dl>
      )}
    </>
  );
}
