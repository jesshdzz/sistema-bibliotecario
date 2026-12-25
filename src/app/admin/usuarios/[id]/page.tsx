import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AvisoGuardado } from "@/components/aviso-guardado";
import { TablaPrestamos } from "@/components/tabla-prestamos";
import { Alerta } from "@/components/ui/alerta";
import { Boton } from "@/components/ui/boton";
import { Dato, Encabezado, Seccion } from "@/components/ui/pagina";
import { Tarjeta } from "@/components/ui/tarjeta";
import {
  ESTADOS_CERRADOS,
  ESTADOS_VIVOS,
  ROLES,
  TIPOS_USUARIO,
  uno,
} from "@/lib/biblioteca";
import { getCarreras } from "@/lib/carreras";
import { puede } from "@/lib/permisos";
import { credencialPendiente, listarPrestamos } from "@/lib/prestamos";
import { exigir } from "@/lib/sesion";
import { obtenerUsuario, resumenUsuario } from "@/lib/usuarios";
import {
  CambiarRol,
  CredencialPendiente,
  ValidarTipo,
} from "./formularios-usuario";

export const metadata: Metadata = { title: "Detalle de usuario" };

const AVISOS: Record<string, string> = {
  tipo_validado: "Tipo validado.",
  rol_actualizado: "Rol actualizado.",
  credencial_entregada: "Credencial entregada.",
};

export default async function DetalleUsuario({
  params,
  searchParams,
}: PageProps<"/admin/usuarios/[id]">) {
  const usuario = await exigir("personal");
  const { id } = await params;
  const aviso = AVISOS[uno((await searchParams).aviso)];
  const u = await obtenerUsuario(id);
  if (!u) notFound();
  const carreras = await getCarreras(u.carrera);
  const pendiente = u.tipoSolicitado !== u.tipoUsuario;
  const [vigente, historial, credencial] = await Promise.all([
    listarPrestamos({ usuarioId: id, estados: ESTADOS_VIVOS }),
    listarPrestamos({ usuarioId: id, estados: ESTADOS_CERRADOS }),
    credencialPendiente(id),
  ]);

  return (
    <>
      <Encabezado
        titulo={u.nombre}
        volver="/admin/usuarios"
        accion={
          vigente.total === 0 && (
            <Boton href={`/admin/prestamos/nuevo?usuario=${u.id}`}>
              Prestar
            </Boton>
          )
        }
      />

      {aviso && <AvisoGuardado>{aviso}</AvisoGuardado>}

      <dl className="tarjeta grid gap-x-6 gap-y-4 p-6 sm:grid-cols-2 xl:grid-cols-3">
        <Dato etiqueta="Correo">
          <span className="break-all">{u.correo}</span>
        </Dato>
        <Dato etiqueta="Rol">{ROLES[u.rol]}</Dato>
        <Dato etiqueta="Tipo">
          {TIPOS_USUARIO[u.tipoUsuario]}
          {pendiente && ` · pide ${TIPOS_USUARIO[u.tipoSolicitado]}`}
        </Dato>
        <Dato etiqueta={pendiente ? "Declaró" : "Datos"}>
          {resumenUsuario(u, carreras, u.tipoSolicitado)}
        </Dato>
      </dl>

      {credencial && (
        <Seccion titulo="Credencial">
          <Tarjeta className="p-6">
            <CredencialPendiente
              usuarioId={u.id}
              prestamoId={credencial.id}
              folio={credencial.folio}
            />
          </Tarjeta>
        </Seccion>
      )}

      <Seccion titulo="Tipo de usuario">
        {u.id === usuario.id ? (
          <Alerta tono="info">
            Otra persona del personal debe validar tu cuenta.
          </Alerta>
        ) : (
          <Tarjeta className="p-6">
            <ValidarTipo usuario={u} carreras={carreras} />
          </Tarjeta>
        )}
      </Seccion>

      {puede(usuario.rol, "roles") && (
        <Seccion titulo="Rol">
          <Tarjeta className="p-6">
            <CambiarRol id={u.id} rol={u.rol} />
          </Tarjeta>
        </Seccion>
      )}

      <Seccion titulo="Préstamo vigente">
        <TablaPrestamos admin conUsuario={false} prestamos={vigente.filas} />
      </Seccion>

      <Seccion titulo="Historial de préstamos">
        <TablaPrestamos admin conUsuario={false} prestamos={historial.filas} />
        {historial.total > historial.filas.length && (
          <p className="mt-3 text-sm text-base-content/70">
            Se ven los {historial.filas.length} más recientes de{" "}
            {historial.total}.
          </p>
        )}
      </Seccion>
    </>
  );
}
