import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AvisoGuardado } from "@/components/aviso-guardado";
import { TablaPrestamos } from "@/components/tabla-prestamos";
import { Alerta } from "@/components/ui/alerta";
import { Dato, Encabezado, Seccion } from "@/components/ui/pagina";
import { Tarjeta } from "@/components/ui/tarjeta";
import {
  esTrabajador,
  type Prestamo,
  ROLES,
  TIPOS_USUARIO,
  uno,
} from "@/lib/biblioteca";
import { getCarreras } from "@/lib/carreras";
import { puede } from "@/lib/permisos";
import type { Carreras } from "@/lib/registro";
import { exigir } from "@/lib/sesion";
import { type DetalleUsuario as Detalle, obtenerUsuario } from "@/lib/usuarios";
import { CambiarRol, ValidarTipo } from "./formularios-usuario";

export const metadata: Metadata = { title: "Detalle de usuario" };

const AVISOS: Record<string, string> = {
  tipo_validado: "Tipo validado.",
  rol_actualizado: "Rol actualizado.",
};

/** Lo declarado (o ya validado) en una línea: «Alumno · 2021020304 · ICO · 5.º semestre». */
function resumen(u: Detalle, carreras: Carreras) {
  const partes: (string | number | null)[] = [TIPOS_USUARIO[u.tipoSolicitado]];
  if (u.tipoSolicitado === "alumno")
    partes.push(
      u.matricula,
      u.carrera && (carreras.get(u.carrera)?.etiqueta ?? u.carrera),
      u.semestre && `${u.semestre}.º semestre`,
    );
  if (esTrabajador(u.tipoSolicitado))
    partes.push(u.numeroTrabajador && `Nº ${u.numeroTrabajador}`);
  return partes.filter(Boolean).join(" · ");
}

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
  // shortcut: sin préstamos hasta circulación (RF-18); conectar a la tabla `prestamo` entonces.
  const vigente: Prestamo[] = [];
  const historial: Prestamo[] = [];

  return (
    <>
      <Encabezado titulo={u.nombre} volver="/admin/usuarios" />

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
          {resumen(u, carreras)}
        </Dato>
      </dl>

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
        <TablaPrestamos admin conUsuario={false} prestamos={vigente} />
      </Seccion>

      <Seccion titulo="Historial de préstamos">
        <TablaPrestamos admin conUsuario={false} prestamos={historial} />
      </Seccion>
    </>
  );
}
