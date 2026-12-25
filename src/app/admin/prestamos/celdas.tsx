import Link from "next/link";
import { BotonDevolver, Material } from "@/components/tabla-prestamos";
import { Insignia } from "@/components/ui/insignia";
import { Indicador } from "@/components/ui/movimiento";
import { Mono, Tabla } from "@/components/ui/tabla";
import { fechaHora, type Prestamo, textoRetraso } from "@/lib/biblioteca";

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

export const CeldaMaterial = ({ p }: { p: Prestamo }) => (
  <td className="min-w-48">
    <Material prestamo={p} conCodigo />
  </td>
);

export function TablaPendientes({ prestamos }: { prestamos: Prestamo[] }) {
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
          <td className="whitespace-nowrap">{fechaHora(p.venceEn)}</td>
          <td className="whitespace-nowrap">
            {p.estado === "vencido" ? (
              <Insignia color="error">{textoRetraso(p.venceEn)}</Insignia>
            ) : (
              <span className="text-base-content/70">En plazo</span>
            )}
          </td>
          <td>
            <BotonDevolver prestamo={p} />
          </td>
        </tr>
      ))}
    </Tabla>
  );
}
