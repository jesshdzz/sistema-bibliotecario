import Form from "next/form";
import Link from "next/link";
import { Boton } from "@/components/ui/boton";
import { Entrada, Opcion, Selector } from "@/components/ui/campo";
import { Encabezado } from "@/components/ui/pagina";
import { Mono, Tabla } from "@/components/ui/tabla";
import { Vacio } from "@/components/ui/tarjeta";
import { ROLES, TIPOS_USUARIO, uno } from "@/lib/biblioteca";
import { exigir } from "@/lib/sesion";
import { buscarUsuarios } from "@/lib/usuarios";

export default async function Usuarios({
  searchParams,
}: PageProps<"/admin/usuarios">) {
  await exigir("personal");
  const sp = await searchParams;
  const q = uno(sp.q);
  const rol = uno(sp.rol);
  const pendientes = uno(sp.pendientes) === "1";
  const pagina = Math.max(1, Number.parseInt(uno(sp.pagina), 10) || 1);
  const { filas, total } = await buscarUsuarios({ q, rol, pendientes, pagina });
  const porPagina = 50;
  const paginas = Math.max(1, Math.ceil(total / porPagina));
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
        <p className="mb-3 text-sm text-base-content/70">
          {total} {total === 1 ? "usuario" : "usuarios"}
        </p>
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
                <td className="min-w-48">
                  <Link
                    href={`/admin/usuarios/${u.id}`}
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
                      · pide {TIPOS_USUARIO[u.tipoSolicitado]}
                    </span>
                  )}
                </td>
                <td>{ROLES[u.rol]}</td>
                <td>
                  {/* shortcut: sin préstamos hasta circulación (RF-18) */}
                  <span className="text-base-content/70">Ninguno</span>
                </td>
              </tr>
            ))}
          </Tabla>
        )}
        {paginas > 1 && (
          <nav
            aria-label="Paginación"
            className="mt-4 flex items-center justify-between gap-3"
          >
            {pagina > 1 ? (
              <Boton href={enlace(pagina - 1)} variante="contorno">
                Anterior
              </Boton>
            ) : (
              <Boton disabled variante="contorno">
                Anterior
              </Boton>
            )}
            <Mono>
              Página {pagina} de {paginas}
            </Mono>
            {pagina < paginas ? (
              <Boton href={enlace(pagina + 1)} variante="contorno">
                Siguiente
              </Boton>
            ) : (
              <Boton disabled variante="contorno">
                Siguiente
              </Boton>
            )}
          </nav>
        )}
      </div>
    </>
  );
}
