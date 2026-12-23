import type { Metadata } from "next";
import {
  BotonEnviar,
  CampoAccion,
  ErrorCampo,
  FormularioAccion,
} from "@/components/formulario-accion";
import { AreaTexto, Entrada, Grupo, Opcion } from "@/components/ui/campo";
import { EntradaRestringida } from "@/components/ui/entrada-restringida";
import { Encabezado, Seccion } from "@/components/ui/pagina";
import { Cifra, Tarjeta } from "@/components/ui/tarjeta";
import { opcionesCatalogo } from "@/lib/catalogo";
import { CATALOGOS } from "@/lib/configuracion";
import {
  CAMPOS_EXIGIBLES,
  type Clave,
  DIAS,
  GRUPOS,
  type Grupo as GrupoParametros,
  getParametros,
  PARAMETROS,
  type Parametros,
} from "@/lib/parametros";
import { exigir } from "@/lib/sesion";
import { guardarParametros } from "./acciones";

export const metadata: Metadata = { title: "Configuración" };

const SIN_PRESTAMOS =
  "Se aplicarán cuando el sistema registre préstamos; mientras tanto, ya puedes dejarlos listos.";
const NOTAS: Partial<Record<GrupoParametros, string>> = {
  prestamos: SIN_PRESTAMOS,
  sanciones: SIN_PRESTAMOS,
  registro:
    "Solo cambian los registros nuevos. Escribe un dominio por línea, sin la arroba.",
};

function Horario({ valor }: { valor: Parametros["biblioteca.horario"] }) {
  return (
    <>
      <Grupo etiqueta="Días abiertos">
        <div className="flex flex-wrap gap-x-6">
          {DIAS.map((dia, i) => (
            <Opcion
              key={dia}
              tipo="checkbox"
              name="biblioteca.horario.dias"
              value={i + 1}
              etiqueta={`${dia[0].toUpperCase()}${dia.slice(1)}`}
              defaultChecked={valor.dias.includes(i + 1)}
            />
          ))}
        </div>
      </Grupo>
      <div className="flex flex-wrap gap-x-4">
        {(["abre", "cierra"] as const).map((k) => (
          <CampoAccion
            key={k}
            nombre={`biblioteca.horario.${k}`}
            etiqueta={k === "abre" ? "Abre" : "Cierra"}
            obligatorio
          >
            <Entrada
              type="time"
              required
              name={`biblioteca.horario.${k}`}
              defaultValue={valor[k]}
              className="w-36"
            />
          </CampoAccion>
        ))}
      </div>
      <ErrorCampo nombre="biblioteca.horario" />
    </>
  );
}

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

/** El control sale del tipo del valor; los compuestos tienen el suyo. */
function Parametro({ clave, valores }: { clave: Clave; valores: Parametros }) {
  if (clave === "biblioteca.horario") return <Horario valor={valores[clave]} />;
  if (clave === "formulario.campos_obligatorios")
    return <CamposObligatorios valor={valores[clave]} />;
  const { etiqueta } = PARAMETROS[clave];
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

export default async function Configuracion() {
  await exigir("gestion");
  const [valores, opciones] = await Promise.all([
    getParametros(),
    opcionesCatalogo(),
  ]);
  const activos = (lista: { activo: boolean }[]) =>
    lista.filter((v) => v.activo).length;

  return (
    <>
      <Encabezado
        titulo="Configuración"
        descripcion="Reglas de la biblioteca y listas que se usan en los formularios. Cada cambio queda registrado con tu nombre."
      />
      <Seccion titulo="Listas">
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-5">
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
      {(Object.keys(GRUPOS) as GrupoParametros[]).map((grupo) => (
        <Seccion key={grupo} titulo={GRUPOS[grupo]}>
          <Tarjeta className="max-w-3xl p-6">
            {NOTAS[grupo] && (
              <p className="mb-3 text-sm text-base-content/70">
                {NOTAS[grupo]}
              </p>
            )}
            <FormularioAccion accion={guardarParametros}>
              <input type="hidden" name="grupo" value={grupo} />
              {(Object.keys(PARAMETROS) as Clave[])
                .filter((clave) => PARAMETROS[clave].grupo === grupo)
                .map((clave) => (
                  <Parametro key={clave} clave={clave} valores={valores} />
                ))}
              <div className="mt-4 flex justify-end">
                <BotonEnviar>Guardar cambios</BotonEnviar>
              </div>
            </FormularioAccion>
          </Tarjeta>
        </Seccion>
      ))}
    </>
  );
}
