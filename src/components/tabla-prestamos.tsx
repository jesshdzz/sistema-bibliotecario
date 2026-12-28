import { Boton } from "@/components/ui/boton";
import { InsigniaEstado } from "@/components/ui/insignia-estado";
import { Mono, Tabla } from "@/components/ui/tabla";
import { Vacio } from "@/components/ui/tarjeta";
import {
  fechaHora,
  laHora,
  MODALIDADES,
  MOTIVOS_CANCELACION,
  type Prestamo,
  textoQuedan,
} from "@/lib/biblioteca";

export function Material({
  prestamo: p,
  conCodigo = false,
}: {
  prestamo: Prestamo;
  conCodigo?: boolean;
}) {
  return (
    <ul className="space-y-1">
      {p.titulos.map((t) => (
        <li key={t.id}>
          <p className="font-medium">{t.titulo}</p>
          {(conCodigo || (t.devueltoEn && !p.devueltoEn)) && (
            <p className="text-sm text-base-content/70">
              {conCodigo && <Mono>{t.codigoBarras}</Mono>}
              {t.devueltoEn && !p.devueltoEn && " Ya devuelto"}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}

export const BotonDevolver = ({ prestamo: p }: { prestamo: Prestamo }) => (
  <Boton href={`/admin/devoluciones?folio=${p.folio}`} tamano="xs">
    Registrar devolución
  </Boton>
);

const quedan = (limite: string) =>
  textoQuedan((Date.parse(limite) - Date.now()) / 1000);

export function TablaPrestamos({
  prestamos,
  admin = false,
  conUsuario = admin,
}: {
  prestamos: Prestamo[];
  admin?: boolean;
  conUsuario?: boolean;
}) {
  if (prestamos.length === 0) {
    return <Vacio>No hay préstamos que mostrar.</Vacio>;
  }
  return (
    <Tabla
      columnas={[
        "Folio",
        ...(conUsuario ? ["Usuario"] : []),
        "Material",
        prestamos.every((p) => p.estado === "pre_prestamo")
          ? "Se recoge"
          : "Vence",
        "Estado",
        ...(admin ? ["Acciones"] : []),
      ]}
    >
      {prestamos.map((p) => (
        <tr key={p.folio}>
          <td>
            <Mono>{p.folio}</Mono>
            <span className="block text-sm text-base-content/70">
              {MODALIDADES[p.modalidad]}
            </span>
          </td>
          {conUsuario && <td className="min-w-36">{p.usuario.nombre}</td>}
          <td className="min-w-40">
            <Material prestamo={p} />
          </td>
          <td className="whitespace-nowrap text-base-content/70">
            {p.estado === "pre_prestamo" && p.limiteRecogida ? (
              <>
                <span className="font-semibold text-base-content">
                  Hasta {laHora(p.limiteRecogida)}
                </span>
                <span className="block text-sm">
                  {quedan(p.limiteRecogida)}
                </span>
              </>
            ) : (
              fechaHora(p.venceEn)
            )}
          </td>
          <td>
            <InsigniaEstado estado={p.estado} />
            {p.motivo && (
              <span className="mt-1 block text-sm text-base-content/70">
                {MOTIVOS_CANCELACION[p.motivo]}
              </span>
            )}
          </td>
          {admin && (
            <td>
              {(p.estado === "activo" || p.estado === "vencido") && (
                <BotonDevolver prestamo={p} />
              )}
              {p.estado === "pre_prestamo" && (
                <Boton
                  href={`/admin/prestamos/nuevo?${new URLSearchParams({ usuario: p.usuario.id })}`}
                  tamano="xs"
                >
                  Entregar
                </Boton>
              )}
            </td>
          )}
        </tr>
      ))}
    </Tabla>
  );
}
