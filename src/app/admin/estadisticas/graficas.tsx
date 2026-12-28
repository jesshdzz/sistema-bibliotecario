import type { completar } from "@/lib/estadisticas";

export const numero = (n: number) => n.toLocaleString("es-MX");

const MESES = "ene feb mar abr may jun jul ago sep oct nov dic".split(" ");

export function Grafica({
  titulo,
  nota,
  ancha = false,
  children,
}: {
  titulo: string;
  nota: string;
  ancha?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section
      className={`tarjeta min-w-0 p-5 ${ancha ? "lg:col-span-2" : ""}`.trim()}
    >
      <h3 className="text-lg font-semibold">{titulo}</h3>
      <p className="mb-5 text-sm text-base-content/70">{nota}</p>
      {children}
    </section>
  );
}

const SinDatos = () => (
  <p className="text-base-content/70">No hay datos con estos filtros.</p>
);

function Barra({
  etiqueta,
  valor,
  max,
  nota,
}: {
  etiqueta: React.ReactNode;
  valor: number;
  max: number;
  nota?: string;
}) {
  return (
    <li>
      <div className="flex items-baseline justify-between gap-3">
        <span>{etiqueta}</span>
        <span className="whitespace-nowrap font-medium tabular-nums">
          {nota && (
            <span className="mr-2 font-normal text-base-content/70">
              {nota}
            </span>
          )}
          {numero(valor)}
        </span>
      </div>
      <div
        aria-hidden="true"
        className="mt-1.5 h-2.5 crece origin-left rounded-r bg-primary [--desde:0_1]"
        style={{ width: `${(valor / max) * 100}%` }}
      />
    </li>
  );
}

type Fila = {
  clave: React.Key;
  etiqueta: React.ReactNode;
  total: number;
  nota?: string;
};

export function Barras({
  filas,
  dosColumnas = false,
}: {
  filas: Fila[];
  dosColumnas?: boolean;
}) {
  if (!filas.length) return <SinDatos />;
  const max = Math.max(1, ...filas.map((f) => f.total));
  return (
    <ul
      className={
        dosColumnas ? "grid gap-x-10 gap-y-4 sm:grid-cols-2" : "space-y-4"
      }
    >
      {filas.map(({ clave, etiqueta, total, nota }) => (
        <Barra
          key={clave}
          etiqueta={etiqueta}
          valor={total}
          max={max}
          nota={nota}
        />
      ))}
    </ul>
  );
}

const MAX_COLUMNAS = 36;

export function Columnas({ filas }: { filas: Fila[] }) {
  if (!filas.length) return <SinDatos />;
  const max = Math.max(1, ...filas.map((f) => f.total));
  const compacta = filas.length > MAX_COLUMNAS / 2;
  const giro = compacta ? "rotate-180 [writing-mode:vertical-rl]" : "";
  const largo = Math.max(...filas.map((f) => String(f.etiqueta).length));
  return (
    <>
      {filas.length > 8 && (
        <p className="mb-3 text-sm text-base-content/70 sm:hidden">
          Desliza la gráfica para ver las columnas anteriores.
        </p>
      )}
      <div className="flex flex-row-reverse overflow-x-auto">
        <ol className="flex min-w-full flex-none">
          {filas.map(({ clave, etiqueta, total }) => (
            <li
              key={clave}
              className={`flex flex-1 flex-col-reverse items-center ${compacta ? "min-w-4" : "min-w-8"}`}
            >
              <span
                className="flex w-full items-start justify-center border-t border-base-300 pt-1.5 text-center text-xs text-base-content/70"
                style={
                  compacta ? { height: `calc(${largo}ch + 1rem)` } : undefined
                }
              >
                <span className={giro}>{etiqueta}</span>
              </span>
              <div
                aria-hidden="true"
                className={`crece origin-bottom rounded-t bg-primary [--desde:1_0] ${compacta ? "w-3" : "w-5"}`}
                style={{ height: (total / max) * 200 }}
              />
              <span
                className={`mb-1 text-xs font-medium tabular-nums ${giro}`.trim()}
              >
                {numero(total)}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </>
  );
}

/** Una columna por año o por mes, con las claves de `periodo`. */
export function Serie({
  titulo,
  nota,
  agrupar,
  filas,
}: {
  titulo: string;
  nota: string;
  agrupar: "anio" | "mes";
  filas: ReturnType<typeof completar>;
}) {
  const [singular, plural] =
    agrupar === "mes" ? ["mes", "meses"] : ["año", "años"];
  return (
    <Grafica
      ancha
      titulo={`${titulo} por ${singular}`}
      nota={
        filas.length > MAX_COLUMNAS
          ? `${nota} Se muestran los ${MAX_COLUMNAS} ${plural} más recientes; elige fechas para ver otros.`
          : nota
      }
    >
      <Columnas
        filas={filas.slice(-MAX_COLUMNAS).map(({ clave, total }) => ({
          clave,
          etiqueta:
            agrupar === "mes"
              ? `${MESES[clave % 12]} ${Math.floor(clave / 12)}`
              : clave,
          total,
        }))}
      />
    </Grafica>
  );
}
