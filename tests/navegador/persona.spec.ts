import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { Bloque } from "@/lib/horario";
import {
  cabe,
  crearCuenta,
  enMinutos,
  escanear,
  libros,
  MATRICULA,
  otraPersona,
  prepararPersonal,
  solicitud,
  vaciar,
} from "./ayudas";

// La persona solicita desde su celular (RF-18 a RF-21).
test.use({ viewport: { width: 375, height: 740 } });

const { bitacora, ejemplar, parametro, prestamo, titulo, user } = schema;
const CORREO = "ana@example.com";
// shortcut: de 23:49 a 23:59 la biblioteca de prueba ya no acepta solicitudes; hace falta simular la hora del servidor.
const VENTANA = 10;
const SIEMPRE: Bloque = {
  dias: [1, 2, 3, 4, 5, 6, 7],
  desde: "00:00",
  fin: "23:59",
  modalidades: ["domicilio", "sala", "fotocopia"],
};

type Cookies = Awaited<ReturnType<typeof prepararPersonal>>;
let personal: Cookies;
let ana: Cookies;
let id: string;

const configurar = (clave: string, valor: unknown) =>
  db
    .insert(parametro)
    .values({ clave, valor })
    .onConflictDoUpdate({ target: parametro.clave, set: { valor } });

test.beforeAll(async ({ playwright, baseURL }) => {
  personal = await prepararPersonal(playwright, baseURL);
  ana = await crearCuenta(playwright, baseURL, CORREO, "Ana Ruiz");
  [{ id }] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, CORREO));
});
test.beforeEach(async ({ context }) => {
  await vaciar(CORREO);
  await configurar("biblioteca.horario", [SIEMPRE]);
  await configurar("prestamo.ventana_recogida_min", VENTANA);
  await configurar("prestamo.max_sin_recoger_dia", 3);
  await tipo("alumno");
  await libros();
  await context.addCookies(ana);
});

const tipo = (
  tipoUsuario: "alumno" | "publico",
  tipoSolicitado: "alumno" | "publico" = tipoUsuario,
) =>
  db
    .update(user)
    .set({
      tipoUsuario,
      tipoSolicitado,
      matricula: MATRICULA,
      carrera: "ICO",
      semestre: 7,
    })
    .where(eq(user.id, id));

const boton = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name });
const enlace = (page: Page, name: string | RegExp) =>
  page.getByRole("link", { name });
const guardadas = () => db.select().from(prestamo).orderBy(prestamo.folio);
const estado = async (utm: string) =>
  (await db.select().from(ejemplar).where(eq(ejemplar.numeroUtm, utm)))[0]
    .estado;

async function ficha(page: Page, nombre: string) {
  const [t] = await db.select().from(titulo).where(eq(titulo.titulo, nombre));
  await page.goto(`/catalogo/${t.id}`);
}
async function juntar(page: Page, ...nombres: string[]) {
  for (const nombre of nombres) {
    await ficha(page, nombre);
    if (nombre === "Cálculo")
      await page.getByRole("radio", { name: "Tomo 1" }).check();
    await boton(page, "Agregar a mi solicitud").click();
    await expect(page.getByText(/ya está en tu solicitud/i)).toBeVisible();
  }
}
/** Abre «Mi solicitud» con una modalidad elegida. */
async function lista(page: Page, modalidad: RegExp = /^En sala/) {
  await page.goto("/solicitud");
  await page.getByRole("radio", { name: modalidad }).check();
}

test("solicitar, ver el tiempo restante y cancelar", async ({ page }, info) => {
  await page.goto("/catalogo");
  await enlace(page, "Álgebra lineal").click();
  await boton(page, "Agregar a mi solicitud").click();
  await expect(page.getByText("Ya está en tu solicitud.")).toBeVisible();
  await expect(page.getByText(/Llevas 1 de 3/)).toBeVisible();
  await enlace(page, "Seguir buscando").click();
  await enlace(page, "Cálculo").click();
  // Son dos tomos: se elige cuál.
  await expect(boton(page, "Agregar a mi solicitud")).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  await page.getByRole("radio", { name: "Tomo 2" }).check();
  await boton(page, "Agregar a mi solicitud").click();
  await expect(page.getByText(/Llevas 2 de 3/)).toBeVisible();
  await cabe(page, []);
  await page.screenshot({ path: info.outputPath("ficha.png"), fullPage: true });

  await enlace(page, /^Mi solicitud 2/).click();
  await expect(page.getByText("Cálculo, tomo 2")).toBeVisible();
  await expect(boton(page, "Solicitar 2 libros")).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  await page
    .getByRole("radio", { name: /^A domicilio Si los recoges/ })
    .check();
  await cabe(page, [/^Solicitar/]);
  await page.screenshot({ path: info.outputPath("lista.png"), fullPage: true });
  expect(await guardadas()).toHaveLength(0);

  // Dos toques seguidos: una solicitud y ningún error.
  await boton(page, "Solicitar 2 libros").dblclick();
  await expect(
    page.getByText("Listo, tus libros están apartados."),
  ).toBeVisible();
  await expect(page.getByRole("timer")).toHaveText(/^Quedan (10:00|9:\d\d)$/);
  await expect(page.locator("#contenido").getByRole("alert")).toHaveCount(0);
  await expect(enlace(page, /^Mi solicitud/)).toHaveCount(0);
  expect(await guardadas()).toMatchObject([
    { estado: "pre_prestamo", modalidad: "domicilio", usuarioId: id },
  ]);
  expect(await estado("8002")).toBe("apartado");
  await cabe(page, [/^Cancelar solicitud/]);
  await page.screenshot({
    path: info.outputPath("cuenta.png"),
    fullPage: true,
  });

  await page.goto("/");
  await expect(page.getByRole("timer")).toBeVisible();
  await expect(boton(page, "Cancelar solicitud")).toHaveCount(0);
  await cabe(page, []);
  await page.screenshot({
    path: info.outputPath("inicio.png"),
    fullPage: true,
  });
  await enlace(page, "Ver o cancelar mi solicitud").click();

  await boton(page, "Cancelar solicitud").click();
  const modal = page.getByRole("dialog", { name: "¿Cancelar la solicitud 1?" });
  await expect(modal).toContainText(
    "Contará como una de las 3 solicitudes que puedes cancelar o no recoger en un día. Hoy no llevas ninguna.",
  );
  await boton(page, "Conservarla").click();
  await expect(modal).toBeHidden();
  expect(await guardadas()).toMatchObject([{ estado: "pre_prestamo" }]);
  await boton(page, "Cancelar solicitud").click();
  await modal.getByRole("button", { name: "Cancelar solicitud" }).click();
  await expect(
    page.getByText("Cancelaste la solicitud 1. Los libros quedaron libres."),
  ).toBeVisible();
  await expect(page.getByText(/Hoy llevas 1 de 3 solicitudes/)).toBeVisible();
  // El motivo se lee sin deslizar la tabla.
  const motivo = page.getByText("La cancelaste");
  await motivo.scrollIntoViewIfNeeded();
  await expect(motivo).toBeInViewport({ ratio: 1 });
  expect(
    await page
      .getByRole("table")
      .locator("..")
      .evaluate((e) => e.scrollLeft),
  ).toBe(0);
  expect(await guardadas()).toMatchObject([{ motivoCancelacion: "persona" }]);
  expect(await estado("8002")).toBe("disponible");
});

test("solicitar y recoger en ventanilla", async ({ page, browser }) => {
  await juntar(page, "Álgebra lineal");
  await lista(page, /^A domicilio/);
  await boton(page, "Solicitar 1 libro").click();
  await expect(page.getByText("Listo, tu libro está apartado.")).toBeVisible();

  const mostrador: BrowserContext = await browser.newContext({
    viewport: { width: 1366, height: 768 },
  });
  await mostrador.addCookies(personal);
  const desk = await mostrador.newPage();
  await desk.goto("/admin");
  await desk
    .getByRole("row", { name: /Ana Ruiz/ })
    .getByRole("link", { name: "Entregar" })
    .click();
  await expect(
    desk.getByRole("heading", { name: "Falta 1 de 1 por escanear" }),
  ).toBeVisible();
  // Es igual al que se apartó.
  await expect(desk.locator("[data-escaneo]")).toBeFocused();
  await escanear(desk, "3321");
  await desk.getByRole("button", { name: "Entregar 1 libro" }).click();
  await expect(
    desk.getByRole("dialog", { name: "Entregado, folio 1" }),
  ).toBeVisible();
  await mostrador.close();

  await page.goto("/perfil");
  await expect(
    page.getByRole("heading", { name: "Préstamo vigente" }),
  ).toBeVisible();
  await expect(page.getByRole("timer")).toHaveCount(0);
  await expect(boton(page, "Cancelar solicitud")).toHaveCount(0);
  expect(await guardadas()).toMatchObject([{ estado: "activo", folio: 1 }]);
  await ficha(page, "Cálculo");
  await expect(
    page.getByText("Primero devuelve los libros del préstamo 1."),
  ).toBeVisible();
});

test("si alguien se lleva antes el último, se dice cuál y los demás se conservan", async ({
  page,
}, info) => {
  await otraPersona();
  await juntar(page, "Álgebra lineal", "Cálculo");
  await lista(page);
  await expect(page.getByText("Ya no hay")).toHaveCount(0);
  await solicitud(["8001"], { usuarioId: "luis" });
  await boton(page, "Solicitar 2 libros").click();
  await expect(page.getByText("No se apartó ningún libro.")).toBeVisible();
  await expect(
    page.getByText(
      /Alguien se llevó antes el último ejemplar de «Cálculo, tomo 1»\. El otro libro sigue en tu solicitud\./,
    ),
  ).toBeVisible();
  expect(await guardadas()).toHaveLength(1);
  await cabe(page, [/^Quitar ese libro/]);
  await page.screenshot({ path: info.outputPath("gano.png"), fullPage: true });

  await boton(page, "Quitar ese libro").click();
  await expect(page.getByText("No se apartó ningún libro.")).toHaveCount(0);
  await expect(page.getByRole("radio", { name: /^En sala/ })).toBeChecked();
  await boton(page, "Solicitar 1 libro").click();
  await expect(page.getByText("Listo, tu libro está apartado.")).toBeVisible();
});

test("dos envíos que llegan juntos al servidor crean una sola, sin error", async ({
  page,
  context,
}) => {
  await juntar(page, "Álgebra lineal");
  await lista(page);
  const otra = await context.newPage();
  await lista(otra);
  await Promise.all(
    [page, otra].map((p) => boton(p, "Solicitar 1 libro").click()),
  );
  for (const p of [page, otra])
    await expect(p.getByText("Listo, tu libro está apartado.")).toBeVisible();
  expect(await guardadas()).toHaveLength(1);
});

test.describe("lo que impide solicitar se dice en la ficha", () => {
  const agregar = (page: Page) => boton(page, "Agregar a mi solicitud");

  test("sin sesión: inicia sesión y vuelve a la ficha", async ({
    page,
    context,
  }) => {
    await context.clearCookies();
    await ficha(page, "Álgebra lineal");
    await expect(agregar(page)).toHaveCount(0);
    const [{ id: titulo_ }] = await db
      .select({ id: titulo.id })
      .from(titulo)
      .where(eq(titulo.titulo, "Álgebra lineal"));
    await enlace(page, "Iniciar sesión para solicitar").click();
    await expect(page).toHaveURL(
      new RegExp(`iniciar-sesion\\?volver=%2Fcatalogo%2F${titulo_}`),
    );
  });

  test("la biblioteca está cerrada: se puede juntar, pero no enviar", async ({
    page,
  }, info) => {
    const ayer =
      (new Date(Date.now() - 6 * 3_600_000).getUTCDay() + 6) % 7 || 7;
    await configurar("biblioteca.horario", [{ ...SIEMPRE, dias: [ayer] }]);
    await ficha(page, "Álgebra lineal");
    await expect(
      page.getByText(/^La biblioteca está cerrada\. Podrás solicitar el /),
    ).toBeVisible();
    await agregar(page).click();
    await enlace(page, "Ver mi solicitud").click();
    await expect(page.getByText(/^La biblioteca está cerrada\./)).toBeVisible();
    await page.getByRole("radio", { name: /^En sala/ }).check();
    await expect(boton(page, "Solicitar 1 libro")).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await page.screenshot({
      path: info.outputPath("cerrada.png"),
      fullPage: true,
    });
  });

  test("falta poco para el cierre", async ({ page }) => {
    await configurar("prestamo.ventana_recogida_min", 1440);
    await ficha(page, "Álgebra lineal");
    await expect(
      page.getByText(
        /^La biblioteca cierra a las 23:59 y ya no da tiempo de recoger\. Podrás solicitar mañana a las 00:00\./,
      ),
    ).toBeVisible();
  });

  test("ya tiene una solicitud, o llegó al tope del día", async ({ page }) => {
    await configurar("prestamo.max_sin_recoger_dia", 1);
    const { id: suya } = await solicitud(["3319"], { usuarioId: id });
    await ficha(page, "Cálculo");
    await expect(
      page.getByText("Ya tienes una solicitud por recoger: folio 1."),
    ).toBeVisible();
    await expect(agregar(page)).toHaveCount(0);
    await enlace(page, "Ver o cancelar mi solicitud").click();
    await boton(page, "Cancelar solicitud").click();
    await expect(page.getByRole("dialog")).toContainText(
      "Con esta, ya no podrás solicitar en línea hasta mañana.",
    );
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Cancelar solicitud" })
      .click();
    const tope = page.getByText(
      "Hoy cancelaste o no recogiste 1 solicitud. Puedes pedir los libros en ventanilla o solicitar en línea mañana.",
    );
    await expect(tope).toBeVisible();
    await ficha(page, "Cálculo");
    await expect(tope).toBeVisible();
    await expect(agregar(page)).toHaveCount(0);
    expect(
      await db.$count(bitacora, eq(bitacora.entidadId, suya)),
    ).toBeGreaterThan(0);
  });

  test("su tipo de usuario no puede, o falta validarlo", async ({ page }) => {
    await tipo("publico");
    await ficha(page, "Álgebra lineal");
    await expect(
      page.getByText(
        "Una cuenta de tipo Público no puede solicitar en línea. Pide los libros en ventanilla.",
      ),
    ).toBeVisible();
    await tipo("publico", "alumno");
    await page.goto("/solicitud");
    await expect(
      page.getByText(/falta validar tu credencial\. Llévala a ventanilla/),
    ).toBeVisible();
    await expect(agregar(page)).toHaveCount(0);
  });
});

test("si vence con la página abierta, lo dice sola", async ({ page }) => {
  await solicitud(["3319"], { usuarioId: id, limiteRecogida: enMinutos(0.1) });
  await page.goto("/perfil");
  await expect(page.getByRole("timer")).toHaveText(/^Quedan 0:0\d$/);
  await expect(
    page.getByText(/^La solicitud 1 venció a la.+ sin que la recogieras/),
  ).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/Hoy llevas 1 de 3 solicitudes/)).toBeVisible();
  await expect(
    page.getByRole("cell", { name: /No se recogió a tiempo/ }),
  ).toBeVisible();
});

test("cerrar hoy avisa que se cancelarán las solicitudes", async ({
  page,
  context,
}) => {
  await context.clearCookies();
  await context.addCookies(personal);
  await page.goto("/admin/configuracion/dias-no-habiles");
  const aviso = page.getByText("Se cancelarán las solicitudes por recoger.");
  const dia = (n: number) =>
    new Date(Date.now() - 6 * 3_600_000 + n * 86_400_000)
      .toISOString()
      .slice(0, 10);
  await page.getByLabel(/^Del/).fill(dia(1));
  await expect(aviso).toHaveCount(0);
  await page.getByLabel(/^Del/).fill(dia(-1));
  await page.getByLabel(/^Al$/).fill(dia(1));
  await expect(aviso).toBeVisible();
});
