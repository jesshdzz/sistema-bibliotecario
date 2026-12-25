import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Boton } from "@/components/ui/boton";
import { Entrada, Opcion, Selector } from "@/components/ui/campo";
import { InsigniaEstado } from "@/components/ui/insignia-estado";
import { Fundido } from "@/components/ui/movimiento";
import { Encabezado } from "@/components/ui/pagina";
import { Paginacion } from "@/components/ui/paginacion";
import { ConPista } from "@/components/ui/pista";
import { Mono, Tabla } from "@/components/ui/tabla";
import { Vacio } from "@/components/ui/tarjeta";
import { leerPagina, ROLES, TIPOS_USUARIO, uno } from "@/lib/biblioteca";
import { exigir } from "@/lib/sesion";
import { buscarUsuarios } from "@/lib/usuarios";

export const metadata: Metadata = { title: "Usuarios" };

const POR_PAGINA = 50;

export default async function Usuarios({
  searchParams,
}: PageProps<"/admin/usuarios">) {
  await exigir("personal");
  const sp = await searchParams;
  const q = uno(sp.q);
  const rol = uno(sp.rol);
  const pendientes = uno(sp.pendientes) === "1";
  const pagina = leerPagina(uno(sp.pagina));
  const { filas, total } = await buscarUsuarios({
    q,
    rol,
    pendientes,
    pagina,
    porPagina: POR_PAGINA,
  });
  const enlace = (n: number) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (rol) p.set("rol", rol);
    if (pendientes) p.set("pendientes", "1");
    p.set("pagina", String(n));
    return `/admin/usuarios?${p}`;
  };

  return (
    <>
      <Encabezado
        titulo="Usuarios"
        descripcion="Cuentas registradas: tipo validado, rol y préstamo vigente."
      />

      {/* key: al cambiar los filtros se vuelve a montar y los campos coinciden con la URL */}
      <Form
        key={`${q}|${rol}|${pendientes}`}
        action="/admin/usuarios"
        className="tarjeta flex flex-wrap items-center gap-3 p-4"
      >
        <Entrada
          type="search"
          name="q"
          defaultValue={q}
          aria-label="Buscar usuario"
          placeholder="Nombre, correo, matrícula o nº de trabajador"
          className="min-w-0 grow basis-64"
        />
        <Selector
          name="rol"
          defaultValue={rol}
          aria-label="Rol"
          className="w-auto grow sm:grow-0"
        >
          <option value="">Todos los roles</option>
          {Object.entries(ROLES).map(([valor, etiqueta]) => (
            <option key={valor} value={valor}>
              {etiqueta}
            </option>
          ))}
        </Selector>
        <Opcion
          tipo="checkbox"
          name="pendientes"
          value="1"
          defaultChecked={pendientes}
          etiqueta="Solo pendientes de validar"
        />
        <Boton type="submit">Buscar</Boton>
        {(q || rol || pendientes) && (
          <Boton href="/admin/usuarios" variante="texto">
            Limpiar
          </Boton>
        )}
      </Form>

      <div>
        <p className="mb-3">
          <strong className="font-semibold">
            {total.toLocaleString("es-MX")}
          </strong>{" "}
          {total === 1 ? "usuario" : "usuarios"}
        </p>
        <Fundido clave={`${q}|${rol}|${pendientes}|${pagina}`}>
          {filas.length === 0 ? (
            <Vacio>No se encontraron usuarios con esos criterios.</Vacio>
          ) : (
            <Tabla
              columnas={[
                "Nombre",
                "Matrícula / nº trab.",
                "Tipo",
                "Rol",
                "Préstamo vigente",
              ]}
            >
              {filas.map((u) => (
                <tr key={u.id}>
                  <td className="min-w-48 wrap-anywhere">
                    <Link
                      href={`/admin/usuarios/${u.id}`}
                      transitionTypes={["adelante"]}
                      className="link link-hover font-medium"
                    >
                      {u.nombre}
                    </Link>
                    <p className="text-sm text-base-content/70">{u.correo}</p>
                  </td>
                  <td>
                    {u.matricula || u.numeroTrabajador ? (
                      <Mono>{u.matricula ?? u.numeroTrabajador}</Mono>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="whitespace-nowrap">
                    {TIPOS_USUARIO[u.tipoUsuario]}
                    {u.tipoSolicitado !== u.tipoUsuario && (
                      <span className="text-base-content/70">
                        {" "}
                        ·{" "}
                        <ConPista texto="Lo declaró al registrarse; falta validarlo con su credencial.">
                          pide {TIPOS_USUARIO[u.tipoSolicitado]}
                        </ConPista>
                      </span>
                    )}
                  </td>
                  <td>{ROLES[u.rol]}</td>
                  <td>
                    {u.prestamo ? (
                      <span className="flex items-center gap-2">
                        <Mono>{u.prestamo.folio}</Mono>
                        <InsigniaEstado estado={u.prestamo.estado} />
                      </span>
                    ) : (
                      <span className="text-base-content/70">Ninguno</span>
                    )}
                  </td>
                </tr>
              ))}
            </Tabla>
          )}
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
