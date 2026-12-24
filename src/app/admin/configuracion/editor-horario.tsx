"use client";

import { useEffect, useState } from "react";
import { Quitar, useFilas } from "@/components/filas";
import {
  ErrorCampo,
  useEstadoFormulario,
} from "@/components/formulario-accion";
import { Boton } from "@/components/ui/boton";
import { Campo, Entrada, Grupo, Opcion } from "@/components/ui/campo";
import {
  DIAS,
  MODALIDADES,
  type Modalidad,
  textoHorario,
} from "@/lib/biblioteca";
import type { Parametros } from "@/lib/parametros";

const NOMBRE = "biblioteca.horario";
const HORAS: {
  campo: "desde" | "hasta" | "fin";
  etiqueta: string;
  ayuda?: string;
}[] = [
  { campo: "desde", etiqueta: "Solicitudes desde" },
  { campo: "hasta", etiqueta: "Solicitudes hasta" },
  {
    campo: "fin",
    etiqueta: "Cierre",
    ayuda: "Hasta aquí se recoge, se entrega y se devuelve en sala.",
  },
];
const MODALIDAD = Object.keys(MODALIDADES) as Modalidad[];

type Horario = Parametros["biblioteca.horario"];
type Props = { valor: Horario };

export function EditorHorario({ valor }: Props) {
  const { estado } = useEstadoFormulario();
  const [previo, setPrevio] = useState({ estado, guardados: 0 });
  if (previo.estado !== estado)
    setPrevio({
      estado,
      guardados: previo.guardados + (estado?.mensaje ? 1 : 0),
    });
  return (
    <Bloques
      key={`${previo.guardados} ${JSON.stringify(valor)}`}
      valor={valor}
    />
  );
}

function Bloques({ valor }: Props) {
  const { filas, agregar, quitar } = useFilas(valor);
  const { revisar } = useEstadoFormulario();
  useEffect(revisar);
  return (
    <>
      <div className="divide-y divide-base-300">
        {filas.map((fila, i) => (
          <Bloque
            key={fila.key}
            clave={fila.key}
            posicion={i}
            inicial={fila.valor}
            nuevo={fila.key >= valor.length}
            alQuitar={filas.length > 1 ? () => quitar(fila.key) : undefined}
          />
        ))}
      </div>
      <ErrorCampo nombre={NOMBRE} />
      <Boton
        variante="contorno"
        tamano="sm"
        className="mt-2"
        onClick={() =>
          agregar({
            dias: [],
            desde: "",
            hasta: "",
            fin: "",
            modalidades: MODALIDAD,
          })
        }
      >
        Agregar bloque
      </Boton>
    </>
  );
}

function Bloque({
  clave,
  posicion,
  inicial,
  nuevo,
  alQuitar,
}: {
  clave: number;
  posicion: number;
  inicial: Horario[number];
  nuevo: boolean;
  alQuitar?: () => void;
}) {
  const { errores } = useEstadoFormulario();
  const [actual, setActual] = useState(inicial);
  const name = (campo: string) => `${NOMBRE}.${clave}.${campo}`;
  const error = (campo: string) => ({
    nombre: `${NOMBRE}.${posicion}.${campo}`,
    error: errores[`${NOMBRE}.${posicion}.${campo}`],
  });
  const leer = (form: HTMLFormElement) => {
    const f = new FormData(form);
    const hora = (campo: string) => String(f.get(name(campo)));
    setActual({
      dias: f.getAll(name("dias")).map(Number),
      desde: hora("desde"),
      hasta: hora("hasta"),
      fin: hora("fin"),
      modalidades: f.getAll(name("modalidades")) as Modalidad[],
    });
  };
  const completo =
    actual.dias.length > 0 &&
    actual.modalidades.length > 0 &&
    actual.desde &&
    actual.fin;
  const titulo = `Bloque ${posicion + 1}`;
  return (
    <fieldset
      aria-label={titulo}
      className={`py-4 first:pt-0 ${nuevo ? "aparece" : ""}`}
      onInput={(e) => e.currentTarget.form && leer(e.currentTarget.form)}
    >
      <input type="hidden" name={NOMBRE} value={clave} />
      <div className="flex items-start justify-between gap-4">
        <h3 className="font-semibold">
          {titulo}
          {completo && (
            <span className="font-normal text-base-content/70">
              {": "}
              {textoHorario([actual])}
            </span>
          )}
        </h3>
        {alQuitar && <Quitar grupo={NOMBRE} className="" onClick={alQuitar} />}
      </div>
      <Grupo etiqueta="Días" obligatorio {...error("dias")}>
        <div className="flex flex-wrap gap-x-6">
          {DIAS.map((dia, d) => (
            <Opcion
              key={dia}
              tipo="checkbox"
              name={name("dias")}
              value={d + 1}
              etiqueta={`${dia[0].toUpperCase()}${dia.slice(1)}`}
              defaultChecked={inicial.dias.includes(d + 1)}
            />
          ))}
        </div>
      </Grupo>
      <div className="flex flex-wrap gap-x-4">
        {HORAS.map(({ campo, etiqueta, ayuda }) => (
          <div
            key={campo}
            className={ayuda ? "w-full sm:w-auto sm:flex-1" : "w-full sm:w-44"}
          >
            <Campo
              etiqueta={etiqueta}
              ayuda={posicion === 0 ? ayuda : undefined}
              obligatorio
              {...error(campo)}
            >
              <Entrada
                type="time"
                required
                name={name(campo)}
                defaultValue={inicial[campo]}
                className="w-full sm:w-44"
              />
            </Campo>
          </div>
        ))}
      </div>
      <Grupo etiqueta="Modalidades" obligatorio {...error("modalidades")}>
        <div className="flex flex-wrap gap-x-6">
          {MODALIDAD.map((m) => (
            <Opcion
              key={m}
              tipo="checkbox"
              name={name("modalidades")}
              value={m}
              etiqueta={MODALIDADES[m]}
              defaultChecked={inicial.modalidades.includes(m)}
            />
          ))}
        </div>
      </Grupo>
    </fieldset>
  );
}
