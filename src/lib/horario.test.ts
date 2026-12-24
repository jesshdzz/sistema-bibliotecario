import { describe, expect, it } from "vitest";
import {
  abrirDia,
  alternarDia,
  alternarModalidad,
  type Bloque,
  cambiarBloque,
  cerrarDia,
  dibujarDia,
  erroresHorario,
  finSolicitudes,
  mover,
  separar,
  unirIguales,
} from "./horario";

const TODAS: Bloque["modalidades"] = ["domicilio", "sala", "fotocopia"];
const b = (
  dias: number[],
  desde = "07:00",
  fin = "20:00",
  modalidades = TODAS,
): Bloque => ({ dias, desde, fin, modalidades });
const L_V = [1, 2, 3, 4, 5];
const corto = (bloques: Bloque[]) =>
  bloques.map((x) => `${x.dias.join("")} ${x.desde}-${x.fin}`);

it("las solicitudes terminan la ventana antes del cierre", () => {
  expect(finSolicitudes(b([1]), 30)).toBe("19:30");
  expect(finSolicitudes(b([1], "07:00", "20:05"), 45)).toBe("19:20");
});

describe("mover", () => {
  const estado = { bloques: [b(L_V), b([6], "09:00", "14:00")], ventana: 30 };
  const tras = (modo: Parameters<typeof mover>[2], delta: number, dia = 3) => {
    const r = mover(estado, dia, modo, delta);
    return [...corto(r.bloques), r.ventana];
  };

  it.each([
    ["todo", 60, ["12345 08:00-21:00", "6 09:00-14:00", 30]],
    ["todo", 64, ["12345 08:00-21:00", "6 09:00-14:00", 30]], // de 10 en 10
    ["todo", 999, ["12345 10:50-23:50", "6 09:00-14:00", 30]],
    ["todo", -999, ["12345 06:00-19:00", "6 09:00-14:00", 30]],
    ["desde", 60, ["12345 08:00-20:00", "6 09:00-14:00", 30]],
    ["desde", 999, ["12345 19:20-20:00", "6 09:00-14:00", 30]],
    ["fin", -180, ["12345 07:00-17:00", "6 09:00-14:00", 30]],
    ["fin", -999, ["12345 07:00-07:40", "6 09:00-14:00", 30]],
    ["fin", 999, ["12345 07:00-23:50", "6 09:00-14:00", 30]],
  ] as const)("%s %i", (modo, delta, esperado) => {
    expect(tras(modo, delta)).toEqual(esperado);
  });

  it("el borde de en medio cambia la ventana de todos, sin tocar las horas", () => {
    const horas = ["12345 07:00-20:00", "6 09:00-14:00"];
    expect(tras("hasta", -30)).toEqual([...horas, 60]);
    expect(tras("hasta", -13)).toEqual([...horas, 45]); // de 5 en 5
    expect(tras("hasta", 999)).toEqual([...horas, 5]);
    // El sábado abre 5 horas: ahí está el tope.
    expect(tras("hasta", -999)).toEqual([...horas, 290]);
  });

  it("un horario que empieza antes de las 6 no salta al moverlo", () => {
    const r = mover({ bloques: [b([1], "05:00")], ventana: 30 }, 1, "fin", -60);
    expect(corto(r.bloques)).toEqual(["1 05:00-19:00"]);
  });
});

describe("días", () => {
  it("separar aparta un día, y al quedar igual se vuelve a unir", () => {
    const separados = separar([b(L_V)], 3);
    expect(corto(separados)).toEqual(["1245 07:00-20:00", "3 07:00-20:00"]);
    expect(corto(unirIguales(separados, 3))).toEqual(["12345 07:00-20:00"]);
    const distinto = cambiarBloque(separados, 3, { fin: "18:00" });
    expect(corto(unirIguales(distinto, 3))).toEqual(corto(distinto));
    // Mismas horas, otras modalidades.
    const enSala = cambiarBloque(separados, 3, { modalidades: ["sala"] });
    expect(unirIguales(enSala, 3)).toHaveLength(2);
  });

  it("sumar un día a un horario lo quita del que tenía", () => {
    const bloques = [b(L_V), b([6], "09:00", "14:00")];
    expect(corto(alternarDia(bloques, 6, 5))).toEqual([
      "1234 07:00-20:00",
      "56 09:00-14:00",
    ]);
    expect(corto(alternarDia(bloques, 1, 6))).toEqual(["123456 07:00-20:00"]);
    expect(corto(alternarDia(bloques, 1, 3))).toEqual([
      "1245 07:00-20:00",
      "6 09:00-14:00",
    ]);
  });

  it("cerrar y abrir un día", () => {
    expect(corto(cerrarDia([b(L_V)], 1))).toEqual(["2345 07:00-20:00"]);
    expect(cerrarDia([b([6])], 6)).toEqual([]);
    expect(abrirDia([b(L_V)], 6, "09:00", "14:00")).toEqual([
      b(L_V),
      b([6], "09:00", "14:00"),
    ]);
  });
});

it("dibujar un día en cualquier sentido, con lo mínimo para la ventana", () => {
  const estado = { bloques: [b(L_V)], ventana: 30 };
  const horas = (de: number, a: number) =>
    corto(dibujarDia(estado, 6, de, a).bloques)[1];
  expect(horas(9 * 60 + 3, 14 * 60)).toBe("6 09:00-14:00");
  expect(horas(14 * 60, 9 * 60)).toBe("6 09:00-14:00");
  expect(horas(540, 545)).toBe("6 09:00-09:40");
  expect(horas(540, 530)).toBe("6 08:20-09:00");
  expect(horas(540, 9999)).toBe("6 09:00-23:50");
  expect(horas(540, -50)).toBe("6 06:00-09:00");
});

it("las modalidades conservan su orden al quitarlas y volverlas a poner", () => {
  const sin = alternarModalidad([b([1])], 1, "domicilio");
  expect(sin[0].modalidades).toEqual(["sala", "fotocopia"]);
  expect(alternarModalidad(sin, 1, "domicilio")).toEqual([b([1])]);
});

it("erroresHorario dice qué días no cumplen", () => {
  expect(erroresHorario({ bloques: [b(L_V)], ventana: 30 })).toEqual([]);
  expect(erroresHorario({ bloques: [], ventana: 30 })).toEqual([
    "Abre al menos un día.",
  ]);
  expect(
    erroresHorario({
      bloques: [
        b([1, 2], "07:00", ""),
        b([3], "09:00", "20:00", []),
        b([5], "09:00", "14:00"),
        b([6], "14:00", "09:00"),
      ],
      ventana: 300,
    }),
  ).toEqual([
    "Lunes y martes: faltan horas.",
    "Miércoles: elige al menos una modalidad.",
    "Viernes: debe abrir más de 300 minutos, que son los que se dan para recoger.",
    "Sábado: el cierre debe ser después de abrir.",
  ]);
});
