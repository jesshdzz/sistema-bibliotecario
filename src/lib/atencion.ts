import { DIAS, MODALIDADES, type Modalidad, textoDias } from "./biblioteca";
import { sumarDias, textoDiaMes } from "./calendario";
import { type Bloque, bloqueDe, finSolicitudes } from "./horario";
import {
  type Calendario,
  diaSemana,
  fechaLocal,
  horaLocal,
  inicioDia,
  limiteRecogida,
  proximaApertura,
} from "./plazos";

const CERRADO = "Cerrado";
const LISTA = new Intl.ListFormat("es");
const LISTA_O = new Intl.ListFormat("es", { type: "disjunction" });

const nombre = (fecha: string) => DIAS[diaSemana(fecha) - 1];
const larga = (fecha: string) => `${nombre(fecha)} ${textoDiaMes(fecha)}`;

/** «hoy», «mañana», «el lunes» o, si falta una semana o más, «el lunes 4 de enero». */
export function nombrarDia(fecha: string, hoy: string) {
  const faltan =
    (inicioDia(fecha).getTime() - inicioDia(hoy).getTime()) / 86_400_000;
  if (faltan === 0) return "hoy";
  if (faltan === 1) return "mañana";
  return `el ${faltan < 7 ? nombre(fecha) : larga(fecha)}`;
}

/**
 * Por qué a esta hora no se puede solicitar en línea ninguna de esas modalidades, y cuándo se podrá. Es lo que
 * se dice antes de elegir los libros y lo que responde `solicitar`.
 */
export function fueraDeHora(
  ahora: Date,
  modalidades: Modalidad[],
  calendario: Calendario,
  ventana: number,
): { texto: string; abre?: { fecha: string; desde: string } } | undefined {
  if (
    modalidades.some(
      (m) => "fecha" in limiteRecogida(ahora, m, calendario, ventana),
    )
  )
    return undefined;
  const hoy = fechaLocal(ahora);
  const hora = horaLocal(ahora);
  const bloque = calendario.noHabiles.has(hoy)
    ? undefined
    : bloqueDe(calendario.horario, diaSemana(hoy));
  const porque =
    !bloque || hora < bloque.desde || hora >= bloque.fin
      ? "La biblioteca está cerrada."
      : hora >= finSolicitudes(bloque, ventana)
        ? `La biblioteca cierra a las ${bloque.fin} y ya no da tiempo de recoger.`
        : `Hoy no se puede pedir ${LISTA_O.format(modalidades.map((m) => MODALIDADES[m].toLowerCase()))}.`;
  const [abre] = modalidades
    .flatMap(
      (modalidad) => proximaApertura(ahora, calendario, { modalidad }) ?? [],
    )
    .sort((a, b) =>
      `${a.fecha}${a.desde}`.localeCompare(`${b.fecha}${b.desde}`),
    );
  return {
    texto: abre
      ? `${porque} Podrás solicitar ${nombrarDia(abre.fecha, hoy)} a las ${abre.desde}.`
      : porque,
    abre,
  };
}

export type Tramo = { dias: { dia: number; esHoy: boolean }[]; horas: string };

export function atencion(
  ahora: Date,
  {
    horario,
    ventana,
    noHabiles,
  }: {
    horario: Bloque[];
    ventana: number;
    noHabiles: { fecha: string; motivo: string }[];
  },
) {
  const hoy = fechaLocal(ahora);
  const hora = horaLocal(ahora);
  const normal = (fecha: string) => bloqueDe(horario, diaSemana(fecha));
  const motivos = new Map(noHabiles.map((d) => [d.fecha, d.motivo]));
  const motivo = (fecha: string) =>
    normal(fecha) ? motivos.get(fecha) : undefined;
  const abierto = (fecha: string) =>
    motivos.has(fecha) ? undefined : normal(fecha);

  const lunes = sumarDias(hoy, 1 - diaSemana(hoy));
  const fechas = DIAS.map((_, i) => sumarDias(lunes, i));
  const horas = (b?: Bloque) => (b ? `${b.desde} a ${b.fin}` : CERRADO);
  const cinta = (bloque: (fecha: string) => Bloque | undefined) => {
    const tramos: Tramo[] = [];
    for (const fecha of fechas) {
      const suyas = horas(bloque(fecha));
      const dia = { dia: diaSemana(fecha), esHoy: fecha === hoy };
      const ultimo = tramos.at(-1);
      if (ultimo?.horas === suyas) ultimo.dias.push(dia);
      else tramos.push({ horas: suyas, dias: [dia] });
    }
    return tramos;
  };

  const bloqueHoy = abierto(hoy);
  const semana = cinta(abierto);
  const comun = { hoy: nombre(hoy), horas: horas(bloqueHoy), semana };
  const notas = [
    ...notasNoHabiles(fechas, motivo, hoy),
    ...horario
      .filter((b) => b.modalidades.length < Object.keys(MODALIDADES).length)
      .map((b) => {
        const cuales = b.modalidades.map((m) => MODALIDADES[m].toLowerCase());
        return `${textoDias(b.dias)}: solo ${LISTA.format(cuales)}.`;
      }),
  ];

  if (bloqueHoy && bloqueHoy.desde <= hora && hora < bloqueHoy.fin) {
    const porCerrar = hora >= finSolicitudes(bloqueHoy, ventana);
    return {
      ...comun,
      notas,
      estado: porCerrar ? ("por_cerrar" as const) : ("abierto" as const),
      titulo: porCerrar ? "Por cerrar" : "Abierto",
      detalle: porCerrar
        ? `Ya no se aceptan solicitudes. Se recoge y se devuelve hasta las ${bloqueHoy.fin}.`
        : `Cierra a las ${bloqueHoy.fin}.`,
      regreso: undefined,
    };
  }

  const abre = proximaApertura(ahora, {
    horario,
    noHabiles: new Set(motivos.keys()),
  });
  return {
    ...comun,
    notas,
    estado: "cerrado" as const,
    titulo: motivo(hoy) ?? "Cerrado por ahora",
    detalle: abre
      ? `Abre ${nombrarDia(abre.fecha, hoy)} a las ${abre.desde}.`
      : "",
    regreso:
      abre && semana.length === 1 && semana[0].horas === CERRADO
        ? { fecha: larga(abre.fecha), semana: cinta(normal) }
        : undefined,
  };
}

function notasNoHabiles(
  fechas: string[],
  motivo: (fecha: string) => string | undefined,
  hoy: string,
) {
  const grupos: { motivo: string; fechas: string[] }[] = [];
  for (const fecha of fechas) {
    const suyo = motivo(fecha);
    const ultimo = grupos.at(-1);
    if (!suyo) continue;
    if (
      ultimo?.motivo === suyo &&
      ultimo.fechas.at(-1) === sumarDias(fecha, -1)
    )
      ultimo.fechas.push(fecha);
    else grupos.push({ motivo: suyo, fechas: [fecha] });
  }
  const dia = (fecha: string) => `${nombre(fecha)} ${Number(fecha.slice(8))}`;
  return grupos
    .filter((g) => !g.fechas.includes(hoy))
    .map((g) => {
      const [del, al] = [dia(g.fechas[0]), dia(g.fechas[g.fechas.length - 1])];
      const cuando =
        del === al
          ? `${del[0].toUpperCase()}${del.slice(1)}`
          : `Del ${del} al ${al}`;
      return `${cuando}: ${g.motivo}.`;
    });
}
