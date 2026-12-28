import type { Metadata } from "next";
import { ActualizarSolo } from "@/components/actualizar-solo";
import { TablaPrestamos } from "@/components/tabla-prestamos";
import { Boton } from "@/components/ui/boton";
import { Encabezado, Seccion } from "@/components/ui/pagina";
import { Mono, Tabla } from "@/components/ui/tabla";
import { Cifra, Vacio } from "@/components/ui/tarjeta";
import { fecha, type Multa } from "@/lib/biblioteca";
import { puede } from "@/lib/permisos";
import {
  contarPorEstado,
  ejemplaresPorRevisar,
  listarPrestamos,
} from "@/lib/prestamos";
import { exigir } from "@/lib/sesion";

export const metadata: Metadata = { title: "Panel de administración" };

const POR_LISTA = 20;

export default async function Resumen() {
  const usuario = await exigir("personal");
  const [totales, porRecoger, vencidos, porRevisar] = await Promise.all([
    contarPorEstado(),
    listarPrestamos({
      estados: ["pre_prestamo"],
      orden: "recoge",
      porPagina: POR_LISTA,
    }),
    listarPrestamos({
      estados: ["vencido"],
      orden: "vence",
      porPagina: POR_LISTA,
    }),
    puede(usuario.rol, "gestion") ? ejemplaresPorRevisar() : undefined,
  ]);
  // shortcut: sin multas hasta construir las sanciones (RF-30 a RF-35)
  const multas: Multa[] = [];
  const multados = new Set(
    multas.filter((m) => m.estado === "pendiente").map((m) => m.usuario.id),
  ).size;

  const cifras = [
    [
      "Solicitudes por recoger",
      totales.pre_prestamo,
      "/admin/prestamos?estado=pre_prestamo",
      "Entregar solicitudes",
    ],
    [
      "Préstamos activos",
      totales.activo,
      "/admin/prestamos?estado=activo",
      "Ver préstamos activos",
    ],
    [
      "Préstamos vencidos",
      totales.vencido,
      "/admin/devoluciones",
      "Registrar devoluciones",
    ],
    ["Usuarios con multa", multados, "/admin/multas", "Ver multas"],
  ] as const;

  return (
    <>
      <Encabezado
        titulo="Panel de administración"
        descripcion={`Pendientes del mostrador al ${fecha(new Date().toISOString())}.`}
      />
      <ul className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {cifras.map(([etiqueta, valor, href, nota]) => (
          <li key={etiqueta}>
            <Cifra etiqueta={etiqueta} valor={valor} href={href} nota={nota} />
          </li>
        ))}
      </ul>
      <ActualizarSolo />
      <Seccion titulo="Por recoger">
        {porRecoger.total === 0 ? (
          <Vacio>No hay solicitudes por recoger.</Vacio>
        ) : (
          <TablaPrestamos admin prestamos={porRecoger.filas} />
        )}
        {porRecoger.total > POR_LISTA && (
          <Boton
            href="/admin/prestamos?estado=pre_prestamo"
            variante="contorno"
            className="mt-4"
          >
            {`Ver las ${porRecoger.total}`}
          </Boton>
        )}
      </Seccion>
      <Seccion titulo="Préstamos vencidos">
        <TablaPrestamos admin prestamos={vencidos.filas} />
        {vencidos.total > POR_LISTA && (
          <Boton
            href="/admin/prestamos?estado=vencido"
            variante="contorno"
            className="mt-4"
          >
            {`Ver los ${vencidos.total}`}
          </Boton>
        )}
      </Seccion>
      {porRevisar && (
        <Seccion titulo="Ejemplares por revisar">
          {porRevisar.length === 0 ? (
            <Vacio>Ningún ejemplar espera revisión.</Vacio>
          ) : (
            <Tabla columnas={["UTM", "Título", "Motivo", "Fecha", "Acciones"]}>
              {porRevisar.map((e) => (
                <tr key={e.id}>
                  <td>
                    <Mono>{e.numeroUtm}</Mono>
                  </td>
                  <td className="min-w-40 font-medium">{e.titulo}</td>
                  <td className="min-w-48 wrap-anywhere">
                    {e.noEncontradoEn ? "No se encontró" : e.nota}
                  </td>
                  <td className="whitespace-nowrap text-base-content/70">
                    {fecha((e.noEncontradoEn ?? e.devueltoEn)?.toISOString())}
                  </td>
                  <td>
                    <Boton
                      href={`/admin/catalogo/${e.tituloId}/ejemplares/${e.id}`}
                      variante="contorno"
                      tamano="xs"
                    >
                      Revisar
                    </Boton>
                  </td>
                </tr>
              ))}
            </Tabla>
          )}
        </Seccion>
      )}
    </>
  );
}
