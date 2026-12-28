import type { Metadata } from "next";
import Form from "next/form";
import { ActualizarSolo } from "@/components/actualizar-solo";
import { TablaPrestamos } from "@/components/tabla-prestamos";
import { Boton } from "@/components/ui/boton";
import { Entrada } from "@/components/ui/campo";
import { Fundido } from "@/components/ui/movimiento";
import { Encabezado } from "@/components/ui/pagina";
import { Paginacion } from "@/components/ui/paginacion";
import { type EstadoPrestamo, leerPagina, uno } from "@/lib/biblioteca";
import { contarPorEstado, listarPrestamos } from "@/lib/prestamos";
import { exigir } from "@/lib/sesion";
import { Pestanas } from "./celdas";

export const metadata: Metadata = { title: "Préstamos" };

const POR_PAGINA = 50;
const FILTROS: ["" | EstadoPrestamo, string][] = [
  ["", "Todos"],
  ["pre_prestamo", "Por recoger"],
  ["activo", "Activos"],
  ["vencido", "Vencidos"],
  ["devuelto", "Devueltos"],
  ["cancelado", "Cancelados"],
];

export default async function Prestamos({
  searchParams,
}: PageProps<"/admin/prestamos">) {
  await exigir("personal");
  const sp = await searchParams;
  const [estado] = FILTROS.find(([e]) => e === uno(sp.estado)) ?? FILTROS[0];
  const q = uno(sp.q);
  const pagina = leerPagina(uno(sp.pagina));
  const [{ filas, total }, totales] = await Promise.all([
    listarPrestamos({
      estados: estado ? [estado] : undefined,
      q,
      orden: estado === "pre_prestamo" ? "recoge" : undefined,
      pagina,
      porPagina: POR_PAGINA,
    }),
    contarPorEstado(q),
  ]);
  const enlace = (n: number) => {
    const p = new URLSearchParams();
    if (estado) p.set("estado", estado);
    if (q) p.set("q", q);
    p.set("pagina", String(n));
    return `/admin/prestamos?${p}`;
  };

  return (
    <>
      <Encabezado
        titulo="Préstamos"
        descripcion="Entrega libros y consulta quién los tiene."
        accion={<Boton href="/admin/prestamos/nuevo">Nuevo préstamo</Boton>}
      />
      <ActualizarSolo />
      {/* key: vuelve a montar el campo para que refleje la búsqueda de la URL */}
      <Form
        key={q}
        action="/admin/prestamos"
        className="tarjeta flex flex-wrap gap-3 p-4"
      >
        {estado && <input type="hidden" name="estado" value={estado} />}
        <Entrada
          type="search"
          name="q"
          defaultValue={q}
          aria-label="Buscar por folio o usuario"
          placeholder="Folio, nombre o matrícula"
          className="min-w-0 grow basis-64"
        />
        <Boton type="submit">Buscar</Boton>
        {q && (
          <Boton
            href={
              estado ? `/admin/prestamos?estado=${estado}` : "/admin/prestamos"
            }
            variante="texto"
          >
            Limpiar
          </Boton>
        )}
      </Form>
      <Pestanas
        filtros={FILTROS.map(([valor, etiqueta]) => ({
          valor,
          etiqueta,
          total: valor
            ? totales[valor]
            : Object.values(totales).reduce((a, b) => a + b, 0),
        }))}
        activo={estado}
        q={q}
      />
      <div>
        <Fundido clave={`${estado}|${q}|${pagina}`}>
          <TablaPrestamos admin prestamos={filas} />
        </Fundido>
        <Paginacion
          pagina={pagina}
          total={total}
          porPagina={POR_PAGINA}
          enlace={enlace}
        />
      </div>
    </>
  );
}
