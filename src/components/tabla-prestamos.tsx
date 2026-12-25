import { Boton } from "@/components/ui/boton";
import { InsigniaEstado } from "@/components/ui/insignia-estado";
import { Mono, Tabla } from "@/components/ui/tabla";
import { Vacio } from "@/components/ui/tarjeta";
import { fechaHora, MODALIDADES, type Prestamo } from "@/lib/biblioteca";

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
        "Vence",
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
            {fechaHora(p.venceEn)}
          </td>
          <td>
            <InsigniaEstado estado={p.estado} />
          </td>
          {admin && (
            <td>
              {(p.estado === "activo" || p.estado === "vencido") && (
                <BotonDevolver prestamo={p} />
              )}
            </td>
          )}
        </tr>
      ))}
    </Tabla>
  );
}
