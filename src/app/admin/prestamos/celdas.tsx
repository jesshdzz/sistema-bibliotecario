import Link from "next/link";
import { Insignia } from "@/components/ui/insignia";
import { Indicador } from "@/components/ui/movimiento";
import { Mono, Tabla } from "@/components/ui/tabla";
import { dias, diasRetraso, fecha, type Prestamo } from "@/lib/biblioteca";

export function Pestanas({
  filtros,
  activo,
  q,
  parametro = "estado",
}: {
  filtros: { valor: string; etiqueta: string; total?: number }[];
  activo: string;
  q?: string;
  parametro?: string;
}) {
  const href = (valor: string) => {
    const params = new URLSearchParams();
    if (valor) params.set(parametro, valor);
    if (q) params.set("q", q);
    return `?${params}`;
  };
  return (
    <div className="-mx-3 overflow-x-auto">
      <div role="tablist" className="tabs tabs-border w-max flex-nowrap">
        {filtros.map(({ valor, etiqueta, total }) => (
          <Link
            key={valor}
            role="tab"
            aria-selected={activo === valor}
            href={href(valor)}
            scroll={false}
            className={`tab gap-2 before:hidden ${activo === valor ? "tab-active font-semibold text-primary" : "text-base-content/70"}`}
          >
            {etiqueta}
            {total !== undefined && (
              <span className="text-base-content/70">
                <Mono>{total}</Mono>
              </span>
            )}
            {activo === valor && (
              <Indicador
                nombre="pestana-activa"
                className="inset-x-(--tab-p) bottom-0 h-0.75 rounded-field bg-primary"
              />
            )}
          </Link>
        ))}
      </div>
    </div>
  );
}

export function CeldaUsuario({ usuario }: { usuario: Prestamo["usuario"] }) {
  return (
    <td className="min-w-40">
      <p className="font-medium">{usuario?.nombre}</p>
      <p className="text-base-content/70">
        <Mono>{usuario?.matricula}</Mono>
      </p>
    </td>
  );
}

export function CeldaMaterial({ p }: { p: Prestamo }) {
  const fuera = p.estado === "activo" || p.estado === "vencido";
  return (
    <td className="min-w-48">
      <ul className="space-y-1">
        {p.titulos.map((t) => (
          <li key={t.id}>
            <p className="font-medium">{t.titulo}</p>
            {fuera && (
              <p className="text-base-content/70">
                <Mono>{t.codigoBarras}</Mono>
              </p>
            )}
          </li>
        ))}
      </ul>
    </td>
  );
}

export function TablaPendientes({
  prestamos,
  accion,
}: {
  prestamos: Prestamo[];
  accion: (p: Prestamo) => React.ReactNode;
}) {
  return (
    <Tabla
      columnas={[
        "Folio",
        "Usuario",
        "Material",
        "Vencimiento",
        "Retraso",
        "Acciones",
      ]}
    >
      {prestamos.map((p) => (
        <tr key={p.folio}>
          <td>
            <Mono>{p.folio}</Mono>
          </td>
          <CeldaUsuario usuario={p.usuario} />
          <CeldaMaterial p={p} />
          <td className="whitespace-nowrap">{fecha(p.venceEn)}</td>
          <td className="whitespace-nowrap">
            {diasRetraso(p.venceEn) > 0 ? (
              <Insignia color="error">{dias(diasRetraso(p.venceEn))}</Insignia>
            ) : (
              <span className="text-base-content/70">En plazo</span>
            )}
          </td>
          <td>{accion(p)}</td>
        </tr>
      ))}
    </Tabla>
  );
}
