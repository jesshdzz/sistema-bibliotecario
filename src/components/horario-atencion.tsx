import type { atencion, Tramo } from "@/lib/atencion";
import { DIAS, textoDias } from "@/lib/biblioteca";

const PUNTOS = {
  abierto: "bg-success",
  por_cerrar: "bg-warning",
  cerrado: "border-2 border-base-content/60",
};

export function HorarioAtencion({
  hoy,
  horas,
  estado,
  titulo,
  detalle,
  semana,
  regreso,
  notas,
}: ReturnType<typeof atencion>) {
  return (
    <>
      <h2 className="sr-only">Horario de atención</h2>
      <p className="text-lg font-semibold">Hoy, {hoy}</p>
      <p className="text-3xl font-semibold">{horas}</p>
      <div className="mt-2 flex gap-2.5">
        <span
          aria-hidden
          className={`mt-1.5 size-3 shrink-0 rounded-full ${PUNTOS[estado]}`}
        />
        <div>
          <p className="font-semibold">{titulo}</p>
          <p className="text-sm text-base-content/70">{detalle}</p>
        </div>
      </div>
      <Cinta tramos={semana} />
      {regreso && (
        <>
          <p className="mt-5 text-sm font-semibold">
            Al volver, desde el {regreso.fecha}
          </p>
          <Cinta tramos={regreso.semana} marcarHoy={false} />
        </>
      )}
      {notas.length > 0 && (
        <div className="mt-3 text-sm text-base-content/70">
          {notas.map((n) => (
            <p key={n}>{n}</p>
          ))}
        </div>
      )}
    </>
  );
}

function Cinta({
  tramos,
  marcarHoy = true,
}: {
  tramos: Tramo[];
  marcarHoy?: boolean;
}) {
  return (
    <ul className="mt-4 flex flex-wrap gap-1.5 text-sm">
      {tramos.map(({ dias, horas }) => {
        const [desde, fin] = horas.split(" a ");
        return (
          <li
            key={dias[0].dia}
            className={`rounded-field border-t-4 bg-base-200 px-0.5 pt-1.5 pb-2 text-center ${fin ? "border-primary" : "border-base-content/30 text-base-content/70"}`}
            style={{ flex: `${dias.length} 1 auto` }}
          >
            <span className="sr-only">
              {textoDias(dias.map((d) => d.dia))}: {horas}
            </span>
            <span
              aria-hidden
              className="mb-1 flex justify-around font-semibold"
            >
              {dias.map(({ dia, esHoy }) => (
                <span
                  key={dia}
                  className={`flex size-6.5 items-center justify-center rounded-selector ${esHoy && marcarHoy ? "bg-base-content text-base-100" : ""}`}
                >
                  {DIAS[dia - 1][0].toUpperCase()}
                </span>
              ))}
            </span>
            <span aria-hidden>
              {fin && dias.length === 1 ? (
                <>
                  {desde}
                  <br />
                  {fin}
                </>
              ) : (
                horas
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
