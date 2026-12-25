import { expect, test } from "vitest";
import {
  cita,
  diasRetraso,
  enTiras,
  erroresVigentes,
  fecha,
  fechaHora,
  filasEjemplares,
  leerPagina,
  losQueSiguen,
  normalizar,
  pieDeImprenta,
  rutaPropia,
  textoRetraso,
} from "./biblioteca";

test("normaliza acentos, mayúsculas y espacios", () => {
  expect(normalizar("  MARÍA López ")).toBe("maria lopez");
});

test("el retraso cuenta días completos desde el vencimiento", () => {
  expect(diasRetraso("2026-11-08T12:00:00Z", "2026-11-15T12:00:00Z")).toBe(7);
  expect(diasRetraso("2026-11-17T12:00:00Z", "2026-11-15T12:00:00Z")).toBe(0);
  expect(diasRetraso(undefined)).toBe(0);
});

test("el retraso de menos de un día también se dice", () => {
  const hasta = "2026-11-15T12:00:00Z";
  expect(textoRetraso("2026-11-15T12:00:00Z", hasta)).toBe("");
  expect(textoRetraso("2026-11-15T11:59:00Z", hasta)).toBe("Menos de 1 día");
  expect(textoRetraso("2026-11-14T12:01:00Z", hasta)).toBe("Menos de 1 día");
  expect(textoRetraso("2026-11-14T12:00:00Z", hasta)).toBe("1 día");
  expect(textoRetraso("2026-11-13T12:00:00Z", hasta)).toBe("2 días");
  expect(textoRetraso(undefined, hasta)).toBe("");
});

test("la fecha se muestra en la zona de México", () => {
  // 03:00 UTC del 15 es todavía el día 14 en la Ciudad de México (UTC-6).
  expect(fecha("2026-11-15T03:00:00Z")).toContain("14");
  expect(fecha()).toBe("—");
  expect(fechaHora("2026-11-15T03:05:00Z")).toBe("14 nov 2026, 9:05 p.m.");
  expect(fechaHora()).toBe("—");
});

test("la cita usa solo los datos que hay y no duplica el punto", () => {
  const t = { autorPrincipal: null, editorial: null, fechaPublicacion: null };
  expect(cita(t)).toBe("");
  expect(
    cita({
      autorPrincipal: "Smith, Robert T.",
      editorial: "McGraw-Hill",
      fechaPublicacion: "2003",
    }),
  ).toBe("Smith, Robert T. McGraw-Hill, 2003.");
  expect(cita({ ...t, fechaPublicacion: "s.f." })).toBe("s.f.");
});

test("el pie de imprenta capturado manda sobre el compuesto", () => {
  const t = {
    lugarPublicacion: "México",
    editorial: "FCE",
    fechaPublicacion: "1955",
    pieImprenta: null,
  };
  expect(pieDeImprenta(t)).toBe("México: FCE, 1955");
  expect(pieDeImprenta({ ...t, editorial: null })).toBe("México: 1955");
  expect(pieDeImprenta({ ...t, lugarPublicacion: null })).toBe("FCE, 1955");
  expect(pieDeImprenta({ ...t, pieImprenta: "México, 1955" })).toBe(
    "México, 1955",
  );
});

test("la página de la URL se acota", () => {
  expect(leerPagina("")).toBe(1);
  expect(leerPagina("0")).toBe(1);
  expect(leerPagina("3")).toBe(3);
  expect(leerPagina("99999999999999999999")).toBe(10_000);
});

test("filasEjemplares: una fila por tomo y copia; el dato único queda vacío", () => {
  expect(filasEjemplares(1, 1)).toEqual([{ volumen: "", copia: "" }]);
  expect(filasEjemplares(1, 2)).toEqual([
    { volumen: "", copia: "1" },
    { volumen: "", copia: "2" },
  ]);
  expect(filasEjemplares(2, 2)).toEqual([
    { volumen: "1", copia: "1" },
    { volumen: "1", copia: "2" },
    { volumen: "2", copia: "1" },
    { volumen: "2", copia: "2" },
  ]);
  expect(filasEjemplares(0, 3)).toEqual([]);
  expect(filasEjemplares(200, 200)).toHaveLength(200);
});

test("rutaPropia solo acepta rutas del propio sitio", () => {
  for (const ruta of ["/admin", "/admin/catalogo?q=a%20b&pagina=3", "/a#b"])
    expect(rutaPropia(ruta)).toBe(ruta);
  for (const ajena of [
    "",
    "admin",
    "https://otro.mx",
    "//otro.mx",
    "/\\otro.mx",
    "/\t/otro.mx",
    "/.//otro.mx",
    "/a/..//otro.mx",
    "javascript:alert(1)",
  ])
    expect(rutaPropia(ajena)).toBe("/");
  expect(rutaPropia("//otro.mx", "/admin/catalogo")).toBe("/admin/catalogo");
});

test("corregir un campo quita su error y el de su grupo, no los demás", () => {
  const errores = {
    isbns: "x",
    "isbns.1.isbn": "x",
    "isbns.10.isbn": "x",
    titulo: "x",
    form: "x",
  };
  const quedan = (...corregidos: string[]) =>
    Object.keys(erroresVigentes(errores, corregidos));
  expect(quedan()).toEqual(Object.keys(errores));
  expect(quedan("isbns.1.isbn")).toEqual(["isbns.10.isbn", "titulo", "form"]);
  expect(quedan("isbns")).toEqual(["titulo", "form"]);
  expect(quedan("titulo", "")).not.toContain("titulo");
});

test("los números libres seguidos salen en una tira", () => {
  const libres = [84, 187, 188, 15730, 15731, 15732, 15740].map((numero) => ({
    numero,
    deBaja: numero === 188,
  }));
  expect(enTiras(libres).map((t) => t.map((x) => x.numero))).toEqual([
    [84],
    [187, 188],
    [15730, 15731, 15732],
    [15740],
  ]);
  expect(enTiras(libres)[1][1].deBaja).toBe(true);
  expect(enTiras([])).toEqual([]);
});

test("los que siguen se saltan los ya puestos en el formulario", () => {
  expect(losQueSiguen(10, 3, [])).toEqual(["10", "11", "12"]);
  expect(losQueSiguen(10, 2, ["10", "12", ""])).toEqual(["11", "13"]);
});
