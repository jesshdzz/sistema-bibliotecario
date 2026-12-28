import type { Metadata } from "next";
import {
  BotonEnviar,
  CampoAccion,
  ErrorCampo,
  FormularioAccion,
} from "@/components/formulario-accion";
import { AreaTexto, Entrada, Grupo, Opcion } from "@/components/ui/campo";
import { EntradaRestringida } from "@/components/ui/entrada-restringida";
import { Fundido } from "@/components/ui/movimiento";
import { Encabezado, Seccion } from "@/components/ui/pagina";
import { Tabla } from "@/components/ui/tabla";
import { Cifra, Tarjeta } from "@/components/ui/tarjeta";
import {
  MODALIDADES,
  type Modalidad,
  TIPOS_USUARIO,
  uno,
} from "@/lib/biblioteca";
import { opcionesCatalogo } from "@/lib/catalogo";
import { CATALOGOS, listarNoHabiles } from "@/lib/configuracion";
import {
  CAMPOS_EXIGIBLES,
  type Clave,
  GRUPOS,
  type Grupo as GrupoParametros,
  getParametros,
  PARAMETROS,
  type Parametros,
} from "@/lib/parametros";
import { fechaLocal } from "@/lib/plazos";
import { exigir } from "@/lib/sesion";
import type { TipoUsuario } from "@/lib/usuarios";
import { Pestanas } from "../prestamos/celdas";
import { guardarParametros } from "./acciones";
import { EditorHorario } from "./editor-horario";

export const metadata: Metadata = { title: "Configuración" };

const PESTANAS = {
  "": "Horario",
  prestamos: "Préstamos y sanciones",
  cuentas: "Cuentas",
  libros: "Libros",
  listas: "Listas",
};
type Pestana = keyof typeof PESTANAS;
// Record: un grupo nuevo sin pestaña no compila.
const PESTANA_DE: Record<GrupoParametros, Pestana> = {
  biblioteca: "",
  prestamos: "prestamos",
  sanciones: "prestamos",
  registro: "cuentas",
  libros: "libros",
};

const NOTAS: Partial<Record<GrupoParametros, string>> = {
  prestamos:
    "Solo cambian los préstamos nuevos: los que ya se entregaron conservan su fecha de devolución. Lo de las solicitudes en línea se aplicará cuando esa función esté disponible.",
  sanciones:
    "Se aplicarán cuando el sistema registre sanciones; mientras tanto, ya puedes dejarlos listos.",
  registro:
    "Solo cambian los registros nuevos. Escribe un dominio por línea, sin la arroba.",
};

function CamposObligatorios({ valor }: { valor: string[] }) {
  return (
    <>
      <Grupo etiqueta={PARAMETROS["formulario.campos_obligatorios"].etiqueta}>
        <p className="text-sm text-base-content/70">
          Título y categoría se exigen siempre.
        </p>
        <div className="grid gap-x-6 sm:grid-cols-2 xl:grid-cols-3">
          {Object.entries(CAMPOS_EXIGIBLES).map(([campo, etiqueta]) => (
            <Opcion
              key={campo}
              tipo="checkbox"
              name="formulario.campos_obligatorios"
              value={campo}
              etiqueta={etiqueta}
              defaultChecked={valor.includes(campo)}
            />
          ))}
        </div>
      </Grupo>
      <ErrorCampo nombre="formulario.campos_obligatorios" />
    </>
  );
}

const POR_TIPO = "usuarios.modalidades_por_tipo";

function ModalidadesPorTipo({ valor }: { valor: Parametros[typeof POR_TIPO] }) {
  const modalidades = Object.entries(MODALIDADES) as [Modalidad, string][];
  return (
    <Grupo etiqueta={PARAMETROS[POR_TIPO].etiqueta}>
      <Tabla estrecha columnas={["Tipo", ...modalidades.map(([, m]) => m)]}>
        {(Object.entries(TIPOS_USUARIO) as [TipoUsuario, string][]).map(
          ([tipo, nombre]) => (
            <tr key={tipo}>
              <th scope="row">{nombre}</th>
              {modalidades.map(([modalidad, etiqueta]) => (
                <td key={modalidad}>
                  <Opcion
                    tipo="checkbox"
                    name={`${POR_TIPO}.${tipo}`}
                    value={modalidad}
                    defaultChecked={valor[tipo].includes(modalidad)}
                    etiqueta={
                      <span className="sr-only">{`${nombre}: ${etiqueta}`}</span>
                    }
                  />
                </td>
              ))}
            </tr>
          ),
        )}
      </Tabla>
      <ErrorCampo nombre={POR_TIPO} />
    </Grupo>
  );
}

const EN_LINEA = "usuarios.solicitan_en_linea";

function TiposEnLinea({ valor }: { valor: Parametros[typeof EN_LINEA] }) {
  return (
    <Grupo etiqueta={PARAMETROS[EN_LINEA].etiqueta}>
      <div className="flex flex-wrap gap-x-6">
        {(Object.entries(TIPOS_USUARIO) as [TipoUsuario, string][]).map(
          ([tipo, etiqueta]) => (
            <Opcion
              key={tipo}
              tipo="checkbox"
              name={EN_LINEA}
              value={tipo}
              etiqueta={etiqueta}
              defaultChecked={valor.includes(tipo)}
            />
          ),
        )}
      </div>
      <ErrorCampo nombre={EN_LINEA} />
    </Grupo>
  );
}

function Parametro({ clave, valores }: { clave: Clave; valores: Parametros }) {
  if (clave === "formulario.campos_obligatorios")
    return <CamposObligatorios valor={valores[clave]} />;
  if (clave === POR_TIPO) return <ModalidadesPorTipo valor={valores[clave]} />;
  if (clave === EN_LINEA) return <TiposEnLinea valor={valores[clave]} />;
  const { etiqueta } = PARAMETROS[clave];
  if (clave === "prestamo.registro_completo_desde")
    return (
      <CampoAccion
        nombre={clave}
        etiqueta={etiqueta}
        ayuda="Déjala vacía mientras se use también el sistema anterior. Las estadísticas avisan que faltan préstamos desde 2020 hasta esta fecha."
      >
        <Entrada
          type="date"
          name={clave}
          defaultValue={valores[clave]}
          className="w-44"
        />
      </CampoAccion>
    );
  const valor =
    clave === "registro.semestre_max"
      ? valores[clave].por_defecto
      : valores[clave];
  if (typeof valor === "boolean")
    return (
      <div className="mt-2">
        <Opcion
          tipo="checkbox"
          name={clave}
          value="1"
          etiqueta={etiqueta}
          defaultChecked={valor}
        />
      </div>
    );
  return (
    <CampoAccion nombre={clave} etiqueta={etiqueta} obligatorio>
      {Array.isArray(valor) ? (
        <AreaTexto
          name={clave}
          rows={3}
          required
          defaultValue={valor.join("\n")}
        />
      ) : typeof valor === "number" ? (
        <EntradaRestringida
          admite="digitos"
          type="number"
          name={clave}
          min={1}
          required
          defaultValue={valor}
          className="w-36"
        />
      ) : (
        <Entrada
          type="time"
          name={clave}
          required
          defaultValue={valor}
          className="w-36"
        />
      )}
    </CampoAccion>
  );
}

export default async function Configuracion({
  searchParams,
}: PageProps<"/admin/configuracion">) {
  await exigir("gestion");
  const [sp, valores, opciones, noHabiles] = await Promise.all([
    searchParams,
    getParametros(),
    opcionesCatalogo(),
    listarNoHabiles(),
  ]);
  const seccion = uno(sp.seccion);
  const activa = Object.hasOwn(PESTANAS, seccion) ? (seccion as Pestana) : "";
  const hoy = fechaLocal(new Date());
  const activos = (lista: { activo: boolean }[]) =>
    lista.filter((v) => v.activo).length;

  return (
    <>
      <Encabezado
        titulo="Configuración"
        descripcion="Reglas de la biblioteca y listas que se usan en los formularios. Cada cambio queda registrado con tu nombre."
      />
      <Pestanas
        parametro="seccion"
        filtros={Object.entries(PESTANAS).map(([valor, etiqueta]) => ({
          valor,
          etiqueta,
        }))}
        activo={activa}
      />
      <Fundido clave={activa}>
        <div
          className={`grid grid-cols-1 items-start gap-8 ${activa === "prestamos" ? "xl:grid-cols-2" : ""}`}
        >
          {(Object.keys(GRUPOS) as GrupoParametros[])
            .filter((grupo) => PESTANA_DE[grupo] === activa)
            .map((grupo) => (
              <Seccion key={grupo} titulo={GRUPOS[grupo]}>
                <Tarjeta className="max-w-3xl p-4 sm:p-6">
                  {NOTAS[grupo] && (
                    <p className="mb-3 text-sm text-base-content/70">
                      {NOTAS[grupo]}
                    </p>
                  )}
                  <FormularioAccion accion={guardarParametros} avisarSinGuardar>
                    <input type="hidden" name="grupo" value={grupo} />
                    {grupo === "biblioteca" ? (
                      <EditorHorario
                        bloques={valores["biblioteca.horario"]}
                        ventana={valores["prestamo.ventana_recogida_min"]}
                      />
                    ) : (
                      <>
                        {(Object.keys(PARAMETROS) as Clave[])
                          .filter((clave) => PARAMETROS[clave].grupo === grupo)
                          .map((clave) => (
                            <Parametro
                              key={clave}
                              clave={clave}
                              valores={valores}
                            />
                          ))}
                        <div className="mt-4 flex justify-end">
                          <BotonEnviar>Guardar cambios</BotonEnviar>
                        </div>
                      </>
                    )}
                  </FormularioAccion>
                </Tarjeta>
              </Seccion>
            ))}
          {activa === "" && (
            <Seccion titulo="Días no hábiles">
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                <Cifra
                  etiqueta="Días no hábiles próximos"
                  valor={noHabiles.filter((d) => d.fecha >= hoy).length}
                  nota="Editar"
                  href="/admin/configuracion/dias-no-habiles"
                />
              </div>
            </Seccion>
          )}
          {activa === "listas" && (
            <Seccion titulo="Listas">
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                <Cifra
                  etiqueta="Categorías"
                  valor={opciones.categorias.filter((c) => c.activa).length}
                  nota="Editar"
                  href="/admin/configuracion/categorias"
                />
                {(Object.keys(CATALOGOS) as (keyof typeof CATALOGOS)[]).map(
                  (ruta) => (
                    <Cifra
                      key={ruta}
                      etiqueta={CATALOGOS[ruta].titulo}
                      valor={activos(opciones[ruta])}
                      nota="Editar"
                      href={`/admin/configuracion/${ruta}`}
                    />
                  ),
                )}
              </div>
            </Seccion>
          )}
        </div>
      </Fundido>
    </>
  );
}
