import type { Metadata } from "next";
import Link from "next/link";
import { AvisoGuardado } from "@/components/aviso-guardado";
import { Boton } from "@/components/ui/boton";
import { Insignia } from "@/components/ui/insignia";
import { Encabezado, Seccion } from "@/components/ui/pagina";
import { Mono, Tabla } from "@/components/ui/tabla";
import { Vacio } from "@/components/ui/tarjeta";
import {
  fechaHora,
  leerFolio,
  type Prestamo,
  textoRetraso,
  todos,
  uno,
} from "@/lib/biblioteca";
import { leerUtm } from "@/lib/formatos";
import {
  buscarPrestado,
  listarPrestamos,
  POR_DEVOLVER,
  prestamoPorDevolver,
} from "@/lib/prestamos";
import { exigir } from "@/lib/sesion";
import {
  CeldaMaterial,
  CeldaUsuario,
  TablaPendientes,
} from "../prestamos/celdas";
import { PanelDevolucion } from "./panel";

export const metadata: Metadata = { title: "Devoluciones" };

const PENDIENTES = 50;
const RECIENTES = 20;

async function buscar(folio: number | undefined, utms: string[]) {
  let prestamo = folio ? await prestamoPorDevolver(folio) : undefined;
  const avisos: { texto: string; desconocido?: boolean }[] =
    folio && !prestamo
      ? [{ texto: `El préstamo ${folio} no está pendiente de devolver.` }]
      : [];
  const escaneados: string[] = [];
  for (const utm of new Set(utms)) {
    const r = await buscarPrestado(utm);
    prestamo ??= r.prestamo;
    if (r.aviso) avisos.push({ texto: r.aviso, desconocido: r.desconocido });
    else if (r.prestamo?.id === prestamo?.id) escaneados.push(utm);
    else
      avisos.push({
        texto: `El ${utm} es del préstamo ${r.prestamo?.folio}, de ${r.prestamo?.usuario.nombre}. Registra primero esta devolución.`,
      });
  }
  return { prestamo, escaneados, avisos };
}

export default async function Devoluciones({
  searchParams,
}: PageProps<"/admin/devoluciones">) {
  await exigir("personal");
  const sp = await searchParams;
  const hecho = leerFolio(uno(sp.aviso));
  const { prestamo, escaneados, avisos } = await buscar(
    leerFolio(uno(sp.folio)),
    todos(sp.utm).map(leerUtm).filter(Boolean),
  );

  return (
    <>
      <Encabezado
        titulo="Devoluciones"
        descripcion="Escanea el código de barras de un libro para abrir su préstamo. Por folio o por persona, búscalo en Préstamos."
      />
      {hecho && (
        <AvisoGuardado>
          <Hecho folio={hecho} />
        </AvisoGuardado>
      )}
      <PanelDevolucion
        prestamo={prestamo}
        escaneados={escaneados}
        avisos={avisos}
      >
        {!prestamo && <Listas />}
      </PanelDevolucion>
    </>
  );
}

async function Hecho({ folio }: { folio: number }) {
  const {
    filas: [p],
  } = await listarPrestamos({ folio });
  if (!p) return "Devolución registrada.";
  if (p.estado !== "devuelto") {
    const quedan = p.titulos.filter((t) => !t.devueltoEn).length;
    return `${quedan === 1 ? "Queda 1 libro" : `Quedan ${quedan} libros`} del préstamo ${folio}.`;
  }
  return (
    <>
      Préstamo {folio} cerrado.
      {p.credencialRetenida && (
        <>
          {" "}
          La credencial de {p.usuario.nombre} sigue en la biblioteca: cuando se
          la entregues, márcalo en{" "}
          <Link href={`/admin/usuarios/${p.usuario.id}`} className="link">
            su ficha
          </Link>
          .
        </>
      )}
    </>
  );
}

async function Listas() {
  const [pendientes, recientes] = await Promise.all([
    listarPrestamos({
      estados: POR_DEVOLVER,
      orden: "vence",
      porPagina: PENDIENTES,
    }),
    listarPrestamos({
      estados: ["devuelto"],
      orden: "cierre",
      porPagina: RECIENTES,
    }),
  ]);
  return (
    <>
      <Seccion titulo="Pendientes de devolver">
        {pendientes.total === 0 ? (
          <Vacio>No hay préstamos pendientes de devolver.</Vacio>
        ) : (
          <TablaPendientes prestamos={pendientes.filas} />
        )}
        {pendientes.total > PENDIENTES && (
          <Boton href="/admin/prestamos" variante="contorno" className="mt-4">
            {`Ver los ${pendientes.total} en Préstamos`}
          </Boton>
        )}
      </Seccion>

      <Seccion titulo="Devoluciones recientes">
        <Tabla
          columnas={[
            "Folio",
            "Usuario",
            "Material",
            "Vencía",
            "Devuelto",
            "Entrega",
          ]}
        >
          {recientes.filas.map((p) => (
            <Reciente key={p.id} p={p} />
          ))}
        </Tabla>
      </Seccion>
    </>
  );
}

const Reciente = ({ p }: { p: Prestamo }) => (
  <tr>
    <td>
      <Mono>{p.folio}</Mono>
    </td>
    <CeldaUsuario usuario={p.usuario} />
    <CeldaMaterial p={p} />
    <td className="whitespace-nowrap text-base-content/70">
      {fechaHora(p.venceEn)}
    </td>
    <td className="whitespace-nowrap">{fechaHora(p.devueltoEn)}</td>
    <td>
      {textoRetraso(p.venceEn, p.devueltoEn) ? (
        <Insignia color="warning">Con retraso</Insignia>
      ) : (
        <Insignia>A tiempo</Insignia>
      )}
    </td>
  </tr>
);
