import type { Metadata } from "next";
import Link from "next/link";
import { Papeleta } from "@/components/papeleta";
import { TablaPrestamos } from "@/components/tabla-prestamos";
import { Alerta } from "@/components/ui/alerta";
import { Insignia } from "@/components/ui/insignia";
import { Dato, Encabezado, Seccion } from "@/components/ui/pagina";
import { Tarjeta, Vacio } from "@/components/ui/tarjeta";
import {
  ESTADOS_CERRADOS,
  ESTADOS_VIVOS,
  esTrabajador,
  ROLES,
  TIPOS_USUARIO,
  type Titulo,
} from "@/lib/biblioteca";
import { getCarreras } from "@/lib/carreras";
import { listarPrestamos } from "@/lib/prestamos";
import { pedirSesion, usuarioSesion } from "@/lib/sesion";

export const metadata: Metadata = { title: "Mi cuenta" };

export default async function Perfil({ searchParams }: PageProps<"/perfil">) {
  const u = await usuarioSesion();
  if (!u) return pedirSesion();
  const [{ solicitud }, carreras, vigentes, historial] = await Promise.all([
    searchParams,
    getCarreras(u.carrera),
    listarPrestamos({ usuarioId: u.id, estados: ESTADOS_VIVOS }),
    listarPrestamos({ usuarioId: u.id, estados: ESTADOS_CERRADOS }),
  ]);
  const [vivo] = vigentes.filas;
  // shortcut: sin solicitudes en línea hasta RF-18
  const titulos: Titulo[] = [];
  const solicitado = titulos.find((t) => t.id === solicitud);

  return (
    <main className="contenedor flex-1 py-8 space-y-8">
      <Encabezado
        titulo="Mi cuenta"
        descripcion="Tus datos y el seguimiento de tus préstamos."
      />

      {solicitado && (
        <Alerta tono="success">
          Solicitud registrada: «{solicitado.titulo}». Recógelo en el mostrador
          con tu credencial.
        </Alerta>
      )}

      <div className="grid gap-8 lg:grid-cols-[320px_1fr] items-start">
        <Tarjeta elemento="aside" className="p-6">
          <p className="text-lg font-semibold">{u.nombre}</p>
          <Insignia color="secondary" className="mt-1">
            {ROLES[u.rol]}
          </Insignia>
          <dl className="space-y-3 mt-6">
            <Dato etiqueta="Correo">
              <span className="break-all">{u.correo}</span>
            </Dato>
            <Dato etiqueta="Tipo de cuenta">
              {TIPOS_USUARIO[u.tipoUsuario]}
              {u.tipoSolicitado !== u.tipoUsuario && (
                <span className="block text-sm text-base-content/70">
                  Te registraste como {TIPOS_USUARIO[u.tipoSolicitado]}: falta
                  validar tu credencial en ventanilla.
                </span>
              )}
            </Dato>
            {u.tipoSolicitado === "alumno" && (
              <>
                <Dato etiqueta="Matrícula" mono>
                  {u.matricula}
                </Dato>
                <Dato etiqueta="Carrera">
                  {carreras.get(u.carrera)?.etiqueta ?? u.carrera}
                </Dato>
                <Dato etiqueta="Semestre">{u.semestre}</Dato>
              </>
            )}
            {esTrabajador(u.tipoSolicitado) && (
              <Dato etiqueta="Número de trabajador" mono>
                {u.numeroTrabajador}
              </Dato>
            )}
          </dl>
        </Tarjeta>

        <div className="space-y-8 min-w-0">
          <Seccion titulo="Préstamo vigente">
            {vivo ? (
              <Tarjeta acento="primary" className="max-w-xl p-6">
                <Papeleta prestamo={vivo} />
              </Tarjeta>
            ) : (
              <Vacio>
                No tienes préstamos vigentes. Busca material en el{" "}
                <Link href="/catalogo" className="link">
                  catálogo
                </Link>
                .
              </Vacio>
            )}
          </Seccion>
          <Seccion titulo="Historial">
            <TablaPrestamos prestamos={historial.filas} />
            {historial.total > historial.filas.length && (
              <p className="mt-3 text-sm text-base-content/70">
                Se ven los {historial.filas.length} más recientes de{" "}
                {historial.total}.
              </p>
            )}
          </Seccion>
        </div>
      </div>
    </main>
  );
}
