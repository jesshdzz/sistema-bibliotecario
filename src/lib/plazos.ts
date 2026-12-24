import { z } from "zod";
import { dias, type Modalidad } from "./biblioteca";
import type { Parametros } from "./parametros";
import type { TipoUsuario } from "./usuarios";

export type Calendario = {
  horario: Parametros["biblioteca.horario"];
  /** Fechas de `dia_no_habil`. */
  noHabiles: ReadonlySet<string>;
};
/** `error` es el mensaje para la persona. */
export type Plazo = { fecha: Date } | { error: string };

const DESFASE = 6 * 3_600_000;
const local = (d: Date) => new Date(d.getTime() - DESFASE).toISOString();
export const fechaLocal = (d: Date) => local(d).slice(0, 10);
const horaLocal = (d: Date) => local(d).slice(11, 16);
const instante = (fecha: string, hora: string) =>
  new Date(Date.parse(`${fecha}T${hora}Z`) + DESFASE);

export function sumarDias(fecha: string, n: number): string {
  const d = new Date(`${fecha}T00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const diaSemana = (fecha: string) =>
  new Date(`${fecha}T00:00Z`).getUTCDay() || 7;

const bloquesDe = (fecha: string, { horario, noHabiles }: Calendario) =>
  noHabiles.has(fecha)
    ? []
    : horario.filter((b) => b.dias.includes(diaSemana(fecha)));

const bloqueEn = (
  cuando: Date,
  modalidad: Modalidad,
  calendario: Calendario,
  tope: "hasta" | "fin",
) =>
  bloquesDe(fechaLocal(cuando), calendario).find(
    (b) =>
      b.modalidades.includes(modalidad) &&
      b.desde <= horaLocal(cuando) &&
      horaLocal(cuando) < b[tope],
  );

const cierreDe = (fecha: string, calendario: Calendario) =>
  bloquesDe(fecha, calendario)
    .map((b) => b.fin)
    .sort()
    .at(-1);

const esDiaVencimiento = (fecha: string, { noHabiles }: Calendario) =>
  diaSemana(fecha) <= 5 && !noHabiles.has(fecha);

const loPrimero = (a: Date, b: Date) => (a < b ? a : b);

/** Hasta cuándo se guarda una solicitud para recogerla. */
export function limiteRecogida(
  solicitud: Date,
  modalidad: Modalidad,
  calendario: Calendario,
  ventanaMin: number,
): Plazo {
  const bloque = bloqueEn(solicitud, modalidad, calendario, "hasta");
  if (!bloque) return { error: "A esta hora no se aceptan solicitudes." };
  return {
    fecha: loPrimero(
      new Date(solicitud.getTime() + ventanaMin * 60_000),
      instante(fechaLocal(solicitud), bloque.fin),
    ),
  };
}

/**
 * Cuándo vence un préstamo que se entrega en `entrega`. No revisa si ese tipo de usuario puede pedir
 * esa modalidad: lo decide `usuarios.modalidades_por_tipo`.
 */
export function vencimiento(
  {
    entrega,
    modalidad,
    tipoUsuario,
    fechaSenalada,
  }: {
    entrega: Date;
    modalidad: Modalidad;
    tipoUsuario: TipoUsuario;
    fechaSenalada?: string;
  },
  calendario: Calendario,
  parametros: Pick<
    Parametros,
    | "prestamo.dias_domicilio"
    | "prestamo.hora_vencimiento"
    | "prestamo.max_dias_profesor"
    | "sala.horas"
  >,
): Plazo {
  const bloque = bloqueEn(entrega, modalidad, calendario, "fin");
  if (!bloque) return { error: "Fuera del horario de entrega." };
  const hoy = fechaLocal(entrega);

  if (modalidad !== "domicilio")
    return {
      fecha: loPrimero(
        new Date(entrega.getTime() + parametros["sala.horas"] * 3_600_000),
        instante(hoy, bloque.fin),
      ),
    };

  if (tipoUsuario === "profesor") {
    // Sin revisarla, JavaScript tomaría 2027-02-30 como 2 de marzo.
    if (!fechaSenalada || !z.iso.date().safeParse(fechaSenalada).success)
      return { error: "Indica la fecha de devolución." };
    if (fechaSenalada < hoy)
      return {
        error: "La fecha de devolución no puede ser anterior a la entrega.",
      };
    const maximo = parametros["prestamo.max_dias_profesor"];
    if (fechaSenalada > sumarDias(hoy, maximo))
      return {
        error: `La fecha de devolución puede ser, como máximo, ${dias(maximo)} después de la entrega.`,
      };
    const cierre = cierreDe(fechaSenalada, calendario);
    if (!cierre) return { error: "La biblioteca está cerrada ese día." };
    return { fecha: instante(fechaSenalada, cierre) };
  }

  let dia = hoy;
  for (let faltan = parametros["prestamo.dias_domicilio"]; faltan > 0; ) {
    dia = sumarDias(dia, 1);
    if (esDiaVencimiento(dia, calendario)) faltan--;
  }
  return { fecha: instante(dia, parametros["prestamo.hora_vencimiento"]) };
}
