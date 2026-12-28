import type { Metadata } from "next";
import Link from "next/link";
import { Papeleta } from "@/components/papeleta";
import { TablaPrestamos } from "@/components/tabla-prestamos";
import { Alerta } from "@/components/ui/alerta";
import { Boton } from "@/components/ui/boton";
import { Insignia } from "@/components/ui/insignia";
import { Dato, Encabezado, Seccion } from "@/components/ui/pagina";
import { Tarjeta, Vacio } from "@/components/ui/tarjeta";
import {
  ESTADOS_CERRADOS,
  ESTADOS_VIVOS,
  esTrabajador,
  laHora,
  type Prestamo,
  ROLES,
  TIPOS_USUARIO,
} from "@/lib/biblioteca";
import { getCarreras } from "@/lib/carreras";
import { fechaLocal } from "@/lib/plazos";
import { listarPrestamos } from "@/lib/prestamos";
import { pedirSesion, usuarioSesion } from "@/lib/sesion";
import { situacion } from "@/lib/solicitudes";
import { CancelarSolicitud } from "./cancelar";

export const metadata: Metadata = { title: "Mi cuenta" };

export default async function Perfil({ searchParams }: PageProps<"/perfil">) {
  const u = await usuarioSesion();
  if (!u) return pedirSesion();
  const [{ nueva }, s, carreras, vigentes, historial] = await Promise.all([
    searchParams,
    situacion(u),
    getCarreras(u.carrera),
    listarPrestamos({ usuarioId: u.id, estados: ESTADOS_VIVOS }),
    listarPrestamos({ usuarioId: u.id, estados: ESTADOS_CERRADOS }),
  ]);
  const [vivo] = vigentes.filas;
  const porRecoger = vivo?.estado === "pre_prestamo";
  const tope = s.parametros["prestamo.max_sin_recoger_dia"];
  // Si hoy se canceló su última solicitud, en el lugar de la papeleta se dice por qué.
  const [ultimo] = historial.filas;
  const cancelada =
    !vivo &&
    ultimo?.estado === "cancelado" &&
    ultimo.devueltoEn &&
    fechaLocal(new Date(ultimo.devueltoEn)) === fechaLocal(s.ahora)
      ? ultimo
      : undefined;

  return (
    <main className="contenedor flex-1 py-8 space-y-8">
      <Encabezado
        titulo="Mi cuenta"
        descripcion="Tus datos y el seguimiento de tus préstamos."
      />

      <div className="grid gap-8 lg:grid-cols-[320px_1fr] items-start">
        <Tarjeta elemento="aside" className="p-6 max-lg:order-2">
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
          <Seccion
            titulo={porRecoger ? "Solicitud por recoger" : "Préstamo vigente"}
          >
            {nueva && porRecoger && (
              <Alerta tono="success" className="aparece mb-4 max-w-xl">
                {vivo.titulos.length === 1
                  ? "Listo, tu libro está apartado."
                  : "Listo, tus libros están apartados."}
              </Alerta>
            )}
            {vivo ? (
              <Tarjeta acento="primary" className="max-w-xl p-6">
                <Papeleta
                  prestamo={vivo}
                  ventana={s.parametros["prestamo.ventana_recogida_min"]}
                />
                {porRecoger && (
                  <CancelarSolicitud
                    key={vivo.id}
                    prestamoId={vivo.id}
                    folio={vivo.folio}
                    uno={vivo.titulos.length === 1}
                    llevas={s.sinRecoger}
                    tope={tope}
                    cuando={s.cuando}
                  />
                )}
              </Tarjeta>
            ) : cancelada ? (
              <div className="aparece max-w-xl space-y-4">
                <Alerta
                  tono={cancelada.motivo === "persona" ? "info" : "warning"}
                >
                  {queLePaso(cancelada)}
                </Alerta>
                {(cancelada.motivo === "persona" ||
                  cancelada.motivo === "no_recogida") && (
                  <p>
                    {s.bloqueo ??
                      `Hoy llevas ${s.sinRecoger} de ${tope} solicitudes canceladas o sin recoger. Al llegar a ${tope}, solo podrás pedir en ventanilla${s.cuando ? ` hasta ${s.cuando}` : ""}.`}
                  </p>
                )}
                <Boton
                  href="/catalogo"
                  variante="contorno"
                  className="max-sm:w-full"
                >
                  Ir al catálogo
                </Boton>
              </div>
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
            <TablaPrestamos propio prestamos={historial.filas} />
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

function queLePaso({ folio, motivo, limiteRecogida, titulos }: Prestamo) {
  const libres =
    titulos.length === 1
      ? "El libro quedó libre."
      : "Los libros quedaron libres.";
  return {
    persona: `Cancelaste la solicitud ${folio}. ${libres}`,
    no_recogida: `La solicitud ${folio} venció${limiteRecogida ? ` a ${laHora(limiteRecogida)}` : ""} sin que la recogieras. ${libres}`,
    suspension: `La solicitud ${folio} se canceló porque la biblioteca suspendió labores. No cuenta contra ti.`,
    no_entregada: `La biblioteca no encontró lo que pediste y canceló la solicitud ${folio}. No cuenta contra ti.`,
  }[motivo ?? "persona"];
}
