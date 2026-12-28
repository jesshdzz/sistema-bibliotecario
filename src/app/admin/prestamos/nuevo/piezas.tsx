import { EtiquetaLomo } from "@/components/etiqueta-lomo";
import { Boton } from "@/components/ui/boton";
import { Mono } from "@/components/ui/tabla";
import { Tarjeta } from "@/components/ui/tarjeta";

const RUTA = "/admin/prestamos/nuevo";
export const conPersona = (id: string) =>
  `${RUTA}?${new URLSearchParams({ usuario: id })}`;

const TRAZOS = {
  success: "M4 12.5l5 5L20 6.5",
  error: "M6 6l12 12M18 6L6 18",
  warning: "M12 5v9M12 18.5v.5",
  barras: "M2 4v16M6 4v16M9 4v16M14 4v16M17 4v16M22 4v16",
  sonido: "M4 9v6h4l5 4V5L8 9H4M17 9a4 4 0 0 1 0 6M19.5 6.5a8 8 0 0 1 0 11",
  silencio: "M4 9v6h4l5 4V5L8 9H4M17 9.5l5 5M22 9.5l-5 5",
  qr: "M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM15 15h2v2M21 15v2M17 21h4M15 20v1M12 3v5M12 12h9M3 12h5M12 16v5",
} as const;

export function Icono({
  nombre,
  className = "size-6",
}: {
  nombre: keyof typeof TRAZOS;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <path d={TRAZOS[nombre]} />
    </svg>
  );
}

// ---------- Pasos ----------

const CIRCULO = {
  hecho: "bg-success text-success-content",
  abierto: "bg-primary text-primary-content",
  pendiente: "border-2 border-base-content/50 text-base-content/70",
} as const;

export function Paso({
  numero,
  estado,
  titulo,
  accion,
  children,
}: {
  numero: number;
  estado: keyof typeof CIRCULO;
  titulo: React.ReactNode;
  accion?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <li
      className={`relative grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-3 pb-6 last:pb-0 not-last:before:absolute not-last:before:top-9 not-last:before:bottom-0 not-last:before:left-4.25 not-last:before:w-0.5 sm:gap-x-4 ${estado === "hecho" ? "not-last:before:bg-success" : "not-last:before:bg-base-300"}`}
    >
      <span
        className={`grid size-9 place-items-center rounded-full font-semibold ${CIRCULO[estado]}`}
      >
        {estado === "hecho" ? (
          <>
            <Icono nombre="success" className="size-5" />
            <span className="sr-only">Listo:</span>
          </>
        ) : (
          numero
        )}
      </span>
      <div className="min-w-0">
        <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-4">
          <h2
            className={`font-sans wrap-anywhere ${estado === "abierto" ? "text-xl font-semibold" : estado === "hecho" ? "text-lg" : "text-lg text-base-content/70"}`}
          >
            {titulo}
          </h2>
          {accion}
        </div>
        {children}
      </div>
    </li>
  );
}

export const Pasos = ({ children }: { children: React.ReactNode }) => (
  <ol className="min-w-0">{children}</ol>
);

export const Columnas = ({ children }: { children: React.ReactNode }) => (
  <div className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_24rem]">
    {children}
  </div>
);

export type Persona = { nombre: string; numero: string; detalle: string };

export const PasoPersonaHecho = ({
  persona: p,
  children,
}: {
  persona: Persona;
  children?: React.ReactNode;
}) => (
  <Paso
    numero={1}
    estado="hecho"
    titulo={
      <>
        <strong className="font-semibold">{p.nombre}</strong>
        {p.numero && <span className="text-base-content/70">, {p.numero}</span>}
      </>
    }
    accion={
      <Boton href={RUTA} variante="texto" tamano="sm" className="max-sm:-ml-3">
        Cambiar persona
      </Boton>
    }
  >
    {children}
  </Paso>
);

// ---------- Resultado de un escaneo ----------

export type Tono = "success" | "warning" | "error";

const BORDE: Record<Tono, string> = {
  success: "border-l-success",
  warning: "border-l-warning",
  error: "border-l-error",
};
const TINTA: Record<Tono, string> = {
  success: "text-success",
  warning: "text-warning",
  error: "text-error",
};

export function Resultado({
  tono,
  texto,
  detalle,
  children,
}: {
  tono: Tono;
  texto: string;
  detalle?: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={`aparece tarjeta mt-3 flex gap-3 border-l-6 px-4 py-3 ${BORDE[tono]}`}
    >
      <span className={TINTA[tono]}>
        <Icono nombre={tono} />
      </span>
      <div className="min-w-0">
        <p className="font-semibold wrap-anywhere">{texto}</p>
        {detalle && <p className="wrap-anywhere">{detalle}</p>}
        {children && (
          <div className="mt-2 flex flex-wrap gap-2">{children}</div>
        )}
      </div>
    </div>
  );
}

// ---------- Papeleta ----------

export type LibroPapeleta = {
  numeroUtm: string;
  titulo: string;
  autor: string | null;
  signatura: string | null;
};

export function Libro({
  libro: l,
  children,
}: {
  libro: LibroPapeleta;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex gap-3">
      {l.signatura && <EtiquetaLomo signatura={l.signatura} />}
      <div className="min-w-0">
        <p className="font-semibold leading-snug wrap-anywhere">{l.titulo}</p>
        <p className="text-sm text-base-content/70 wrap-anywhere">
          {l.autor && `${l.autor}, `}
          <Mono>{l.numeroUtm}</Mono>
        </p>
        {children}
      </div>
    </div>
  );
}

export const Hueco = ({
  falta = false,
  children,
}: {
  falta?: boolean;
  children: React.ReactNode;
}) => (
  <p
    className={`rounded-field border border-dashed px-3 py-2 ${falta ? "border-warning font-semibold text-warning" : "border-base-content/50 text-base-content/70"}`}
  >
    {children}
  </p>
);

export function Huecos({
  libres,
  vacia,
  falta = false,
}: {
  libres: number;
  vacia: boolean;
  falta?: boolean;
}) {
  if (libres > 3)
    return (
      <Hueco falta={falta}>
        {vacia ? "Falta el primer libro" : `Caben otros ${libres} libros`}
      </Hueco>
    );
  return Array.from({ length: libres }, (_, i) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: son lugares, no cosas
    <Hueco key={i} falta={falta && i === 0}>
      {vacia && i === 0 ? "Falta el primer libro" : "Cabe otro libro"}
    </Hueco>
  ));
}

export function PapeletaNueva({
  persona: p,
  solicitud,
  lugares,
  vence,
  children,
}: {
  persona?: Persona;
  solicitud?: { folio: number; plazo: React.ReactNode };
  lugares: React.ReactNode;
  vence?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Tarjeta
      acento="primary"
      elemento="section"
      className="divide-y divide-base-300 px-5 xl:sticky xl:top-4 *:py-4"
    >
      <header className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 className="font-sans text-lg font-semibold">
          {solicitud ? `Solicitud ${solicitud.folio}` : "Papeleta"}
        </h2>
        <p className="text-sm text-base-content/70">
          {solicitud ? solicitud.plazo : "El folio sale al entregar"}
        </p>
      </header>
      {p ? (
        <div>
          <p className="text-lg font-semibold wrap-anywhere">{p.nombre}</p>
          {p.numero && <Mono>{p.numero}</Mono>}
          <p className="text-sm text-base-content/70">{p.detalle}</p>
        </div>
      ) : (
        <div>
          <Hueco falta>Falta la persona</Hueco>
        </div>
      )}
      <div className="space-y-3">{lugares}</div>
      {vence && (
        <div>
          <p className="mb-1 text-sm text-base-content/70">Vence</p>
          {vence}
        </div>
      )}
      <div className="-mt-px rounded-b-box border-t border-base-300 bg-base-100 xl:sticky xl:bottom-0">
        {children}
      </div>
    </Tarjeta>
  );
}

export const PapeletaVacia = ({
  persona,
  maximo,
  porque,
}: {
  persona?: Persona;
  maximo: number;
  porque: string;
}) => (
  <PapeletaNueva
    persona={persona}
    lugares={<Huecos libres={maximo} vacia />}
    vence={<Hueco>Falta elegir cómo se lo lleva</Hueco>}
  >
    <p className="mb-3 font-semibold text-warning">{porque}</p>
    <Boton tamano="lg" anchoCompleto bloqueo={porque}>
      Entregar
    </Boton>
  </PapeletaNueva>
);
