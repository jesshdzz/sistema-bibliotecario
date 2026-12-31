import { z } from "zod";
import { dias, type Modalidad } from "./biblioteca";
import { sumarDias } from "./calendario";
import { type Bloque, finSolicitudes } from "./horario";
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
export const horaLocal = (d: Date) => local(d).slice(11, 16);
export const instante = (fecha: string, hora: string) =>
  new Date(Date.parse(`${fecha}T${hora}Z`) + DESFASE);

export const diaSemana = (fecha: string) =>
  new Date(`${fecha}T00:00Z`).getUTCDay() || 7;

const bloquesDe = (fecha: string, { horario, noHabiles }: Calendario) =>
  noHabiles.has(fecha)
    ? []
    : horario.filter((b) => b.dias.includes(diaSemana(fecha)));

const bloqueEn = (
  cuando: Date,
  modalidad: Modalidad,
  calendario: Calendario,
  tope: (b: Bloque) => string = (b) => b.fin,
) =>
  bloquesDe(fechaLocal(cuando), calendario).find(
    (b) =>
      b.modalidades.includes(modalidad) &&
      b.desde <= horaLocal(cuando) &&
      horaLocal(cuando) < tope(b),
  );

const cierreDe = (fecha: string, calendario: Calendario) =>
  bloquesDe(fecha, calendario)
    .map((b) => b.fin)
    .sort()
    .at(-1);

const esDiaVencimiento = (fecha: string, calendario: Calendario) =>
  diaSemana(fecha) <= 5 && bloquesDe(fecha, calendario).length > 0;

const MAX_BUSQUEDA = 366;
const SIN_DIA = {
  error: `No hay ningún día para devolverlo en los próximos ${MAX_BUSQUEDA} días. Revisa el horario y los días no hábiles.`,
};
function siguienteDia(fecha: string, sirve: (dia: string) => boolean) {
  for (let i = 1; i <= MAX_BUSQUEDA; i++) {
    const dia = sumarDias(fecha, i);
    if (sirve(dia)) return dia;
  }
}

function aLaHora(dia: string, hora: string, calendario: Calendario) {
  const abreAntes = bloquesDe(dia, calendario).some((b) => b.desde < hora);
  const cierre = cierreDe(dia, calendario);
  return instante(dia, abreAntes || !cierre ? hora : cierre);
}

/** El primer instante de ese día en la biblioteca. */
export const inicioDia = (fecha: string) => instante(fecha, "00:00");

export const abiertoEn = (
  cuando: Date,
  modalidad: Modalidad,
  calendario: Calendario,
) => !!bloqueEn(cuando, modalidad, calendario);

/** Cuándo vuelve a abrir. Con la biblioteca abierta, es la vez siguiente. */
export function proximaApertura(
  ahora: Date,
  calendario: Calendario,
  {
    modalidad,
    saltaHoy = false,
  }: { modalidad?: Modalidad; saltaHoy?: boolean } = {},
): { fecha: string; desde: string } | undefined {
  const hoy = fechaLocal(ahora);
  for (let i = saltaHoy ? 1 : 0; i <= MAX_BUSQUEDA; i++) {
    const fecha = sumarDias(hoy, i);
    const [desde] = bloquesDe(fecha, calendario)
      .filter((b) => !modalidad || b.modalidades.includes(modalidad))
      .map((b) => b.desde)
      .filter((d) => i > 0 || d > horaLocal(ahora))
      .sort();
    if (desde) return { fecha, desde };
  }
}

const loPrimero = (a: Date, b: Date) => (a < b ? a : b);

/** Hasta cuándo se guarda una solicitud para recogerla. */
export function limiteRecogida(
  solicitud: Date,
  modalidad: Modalidad,
  calendario: Calendario,
  ventanaMin: number,
): Plazo {
  const bloque = bloqueEn(solicitud, modalidad, calendario, (b) =>
    finSolicitudes(b, ventanaMin),
  );
  return bloque
    ? { fecha: new Date(solicitud.getTime() + ventanaMin * 60_000) }
    : { error: "A esta hora no se aceptan solicitudes." };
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
  const bloque = bloqueEn(entrega, modalidad, calendario);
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
  for (let i = 0; i < parametros["prestamo.dias_domicilio"]; i++) {
    const siguiente = siguienteDia(dia, (d) => esDiaVencimiento(d, calendario));
    if (!siguiente) return SIN_DIA;
    dia = siguiente;
  }
  return {
    fecha: aLaHora(dia, parametros["prestamo.hora_vencimiento"], calendario),
  };
}

/**
 * La fecha de un préstamo a domicilio ya entregado con el calendario de ahora: la misma, si ese día
 * todavía se puede devolver; si no, una posterior.
 */
export function ajustarVencimiento(
  venceEn: Date,
  tipoUsuario: TipoUsuario,
  calendario: Calendario,
  horaVencimiento: string,
): Plazo {
  const profesor = tipoUsuario === "profesor";
  const sirve = (dia: string) =>
    profesor
      ? bloquesDe(dia, calendario).length > 0
      : esDiaVencimiento(dia, calendario);
  const dia = fechaLocal(venceEn);
  if (sirve(dia))
    return { fecha: aLaHora(dia, horaLocal(venceEn), calendario) };
  const siguiente = siguienteDia(dia, sirve);
  if (!siguiente) return SIN_DIA;
  const cierre = profesor && cierreDe(siguiente, calendario);
  return {
    fecha: cierre
      ? instante(siguiente, cierre)
      : aLaHora(siguiente, horaVencimiento, calendario),
  };
}
