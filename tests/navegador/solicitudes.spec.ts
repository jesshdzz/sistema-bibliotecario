import { expect, type Page, test } from "@playwright/test";
import { eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import {
  abrir,
  asentar,
  cabe,
  campoLibro,
  campoPersona,
  escanear,
  MATRICULA,
  persona,
  prepararPersonal,
  tabHasta,
  vaciar,
} from "./ayudas";

const { categoria, ejemplar, prestamo, prestamoItem, titulo, user } = schema;

let cookies: Awaited<ReturnType<typeof prepararPersonal>>;
test.beforeAll(async ({ playwright, baseURL }) => {
  cookies = await prepararPersonal(playwright, baseURL);
});
test.beforeEach(async ({ context }) => {
  await vaciar();
  await context.addCookies(cookies);
});

// ---------- Ayudas ----------

const enMinutos = (n: number) => new Date(Date.now() + n * 60_000);

/** Tres ejemplares iguales de «Álgebra lineal» y los dos tomos de «Cálculo». */
async function libros() {
  const [{ id: categoriaId }] = await db
    .select({ id: categoria.id })
    .from(categoria)
    .where(eq(categoria.nombre, "Libros y revistas"));
  for (const [nombre, copias] of [
    ["Álgebra lineal", { "3319": null, "3320": null, "3321": null }],
    ["Cálculo", { "8001": "1", "8002": "2" }],
  ] as const) {
    const [t] = await db
      .insert(titulo)
      .values({ titulo: nombre, categoriaId, clasificacionLcc: "QA184 K646" })
      .returning();
    for (const [numeroUtm, volumen] of Object.entries(copias))
      await db.insert(ejemplar).values({ tituloId: t.id, numeroUtm, volumen });
  }
}

/** Una solicitud por recoger, sin pasar por la pantalla de la persona. */
async function solicitud(
  utms: string[],
  { usuarioId = "ana", limiteRecogida = enMinutos(20) } = {},
) {
  const copias = await db
    .update(ejemplar)
    .set({ estado: "apartado" })
    .where(inArray(ejemplar.numeroUtm, utms))
    .returning();
  return db.transaction(async (tx) => {
    const [p] = await tx
      .insert(prestamo)
      .values({ usuarioId, modalidad: "domicilio", limiteRecogida })
      .returning();
    await tx
      .insert(prestamoItem)
      .values(copias.map((c) => ({ prestamoId: p.id, ejemplarId: c.id })));
    return p;
  });
}
const otraPersona = (datos: Partial<typeof user.$inferInsert> = {}) =>
  db.insert(user).values({
    id: "luis",
    name: "Luis Soto",
    email: "luis@example.com",
    tipoUsuario: "empleado",
    tipoSolicitado: "empleado",
    ...datos,
  });

const guardado = async () => (await db.select().from(prestamo))[0];
const estado = async (utm: string) =>
  (await db.select().from(ejemplar).where(eq(ejemplar.numeroUtm, utm)))[0]
    .estado;

const papeleta = (page: Page) =>
  page.locator("section").filter({ hasText: /Se entrega hasta/ });
const apartado = (page: Page, nombre: string) =>
  page
    .getByRole("list", { name: "Lo que apartó" })
    .getByRole("listitem")
    .filter({ hasText: nombre });
const boton = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name });
const entregar = (page: Page) => boton(page, /^Entregar( \d+ libros?)?$/);
/** Con todo listo, junto a «Entregar» se dice cómo se lo lleva y cuándo vence. */
const listo = (page: Page) =>
  papeleta(page).getByText(/^A domicilio, vence .+ [ap]\.m\.$/);
const deAna = "/admin/prestamos/nuevo?usuario=ana";

// ---------- Encontrarla ----------

test("se abre con la credencial y se entrega solo con teclado", async ({
  page,
}) => {
  await persona();
  await libros();
  await solicitud(["3319", "8001"]);
  await abrir(page, "/admin/prestamos/nuevo");
  await escanear(page, `${MATRICULA}|ICO|7|ACTIVO`);
  await expect(
    page.getByRole("heading", { name: "Faltan 2 de 2 por escanear" }),
  ).toBeVisible();
  await expect(papeleta(page)).toContainText("Solicitud 1");
  await expect(papeleta(page)).toContainText(/quedan (19|20) min/);
  // La modalidad que pidió ya viene puesta.
  await expect(
    page.getByRole("heading", { name: /^A domicilio, vence/ }),
  ).toBeVisible();
  await expect(entregar(page)).toHaveAttribute("aria-disabled", "true");

  await escanear(page, "3319");
  await expect(page.getByText("Es el que se apartó.")).toBeVisible();
  await expect(
    papeleta(page)
      .getByRole("paragraph")
      .filter({ hasText: "Falta escanear «Cálculo, tomo 1»" }),
  ).toBeVisible();
  await escanear(page, "8001");
  await expect(listo(page)).toBeVisible();
  await tabHasta(page, boton(page, "Entregar 2 libros"));
  await page.keyboard.press("Space");
  await expect(
    page.getByRole("dialog", { name: "Entregado, folio 1" }),
  ).toContainText("Cálculo, tomo 1");
  expect(await guardado()).toMatchObject({ estado: "activo", folio: 1 });
  expect(await db.$count(prestamo)).toBe(1);
});

test("se abre con el folio; si también es el número de alguien, se elige", async ({
  page,
}) => {
  await persona();
  await libros();
  await solicitud(["3319"]);
  await abrir(page, "/admin/prestamos/nuevo");
  await escanear(page, "1");
  await expect(page).toHaveURL(/usuario=ana/);

  await otraPersona({ numeroTrabajador: "1" });
  await abrir(page, "/admin/prestamos/nuevo");
  await escanear(page, "1");
  await expect(
    page.getByText(
      /«1» es un folio y también está en los datos de una persona/,
    ),
  ).toBeVisible();
  await expect(page.getByRole("option", { name: /Luis Soto/ })).toBeVisible();
  await expect(page.getByRole("option").first()).toContainText(
    "Solicitud 1, de Ana Ruiz",
  );
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/usuario=ana/);
});

test("un folio cancelado hoy se dice; las que siguen por recoger se enlazan", async ({
  page,
}) => {
  await persona();
  await otraPersona();
  await libros();
  await solicitud(["3319"], { limiteRecogida: enMinutos(-1) });
  await solicitud(["3320"], { usuarioId: "luis" });
  await abrir(page, "/admin/prestamos/nuevo");
  await escanear(page, "1");
  await expect(
    page.getByText("La solicitud 1 ya no está por recoger"),
  ).toBeVisible();
  await expect(campoPersona(page)).toBeFocused();
  await page.getByRole("link", { name: "2, Luis Soto" }).click();
  await expect(papeleta(page)).toContainText("Solicitud 2");
});

// ---------- Entregarla ----------

test("otro ejemplar igual reemplaza al apartado; el de otra persona, no", async ({
  page,
}) => {
  await persona();
  await otraPersona();
  await libros();
  await solicitud(["3319"]);
  await solicitud(["3320"], { usuarioId: "luis" });
  await abrir(page, deAna);
  await escanear(page, "3320");
  await expect(page.getByText("Está apartado para otra persona")).toBeVisible();
  await expect(
    page.getByText("De este título y tomo puedes entregar el 3319 o el 3321."),
  ).toBeVisible();

  await escanear(page, "3321");
  await expect(
    page.getByText("Es igual al 3319, que se apartó. Se lleva este."),
  ).toBeVisible();
  const perdido = page.getByRole("checkbox", {
    name: "El 3319 no se encontró",
  });
  await expect(perdido).not.toBeChecked();
  await perdido.click();
  await expect(campoLibro(page)).toBeFocused();
  await entregar(page).click();
  await expect(page.getByRole("dialog")).toContainText(
    "Por revisar, porque no se encontró: el 3319.",
  );
  expect([await estado("3319"), await estado("3321")]).toEqual([
    "no_disponible",
    "prestado",
  ]);
});

test("«No se encontró» se conserva al escanear otro igual", async ({
  page,
}) => {
  await persona();
  await libros();
  await solicitud(["3319"]);
  await abrir(page, deAna);
  await boton(page, "No se encontró").click();
  await expect(apartado(page, "Álgebra lineal")).toContainText(
    "No se encontró: queda por revisar.",
  );
  await escanear(page, "3320");
  await expect(
    page.getByRole("checkbox", { name: "El 3319 no se encontró" }),
  ).toBeChecked();
});

test("se lleva menos y agrega otro; otro tomo se avisa", async ({ page }) => {
  await persona();
  await libros();
  await solicitud(["3319", "8001"]);
  await abrir(page, deAna);
  await escanear(page, "8002");
  await expect(
    page.getByText("El 8002 es el tomo 2, y el que apartó es el tomo 1"),
  ).toBeVisible();
  await expect(
    papeleta(page).getByText("Agregado en ventanilla"),
  ).toBeVisible();
  await apartado(page, "Cálculo")
    .getByRole("button", { name: "No lo lleva" })
    .click();
  await expect(campoLibro(page)).toBeFocused();
  await expect(apartado(page, "Cálculo")).toContainText("queda libre");
  // Escanear otro no borra lo que ya se dijo.
  await escanear(page, "3319");
  await expect(listo(page)).toBeVisible();
  await expect(apartado(page, "Cálculo")).toContainText("queda libre");
  await boton(page, "Cambiar modalidad").click();
  await page.getByRole("radio", { name: /^En sala/ }).click();
  await expect(page).toHaveURL(/modalidad=sala/);
  await boton(page, "Entregar 2 libros").click();
  await expect(page.getByRole("dialog")).toContainText("2 libros");
  expect(await guardado()).toMatchObject({
    estado: "activo",
    modalidad: "sala",
  });
  expect([
    await estado("3319"),
    await estado("8001"),
    await estado("8002"),
  ]).toEqual(["en_sala", "disponible", "en_sala"]);
});

for (const [marca, motivo, dice] of [
  ["No lo lleva", "persona", "Cuenta entre las que la persona canceló hoy."],
  ["No se encontró", "no_entregada", "No cuenta contra la persona."],
] as const)
  test(`si no se lleva nada, se cancela: «${marca}»`, async ({ page }) => {
    await persona();
    await libros();
    await solicitud(["3319", "8001"]);
    await abrir(page, deAna);
    await boton(page, marca).first().click();
    await expect(boton(page, "Deshacer")).toHaveCount(1);
    await boton(page, "No lo lleva").click();
    const cancelar = boton(page, "Cancelar solicitud");
    await cancelar.focus();
    await escanear(page, "9999");
    await asentar(page);
    expect(await guardado()).toMatchObject({ estado: "pre_prestamo" });
    await cancelar.focus();
    await page.keyboard.press("Space");
    await expect(page.getByText("Solicitud 1 cancelada")).toBeVisible();
    await expect(page.getByText(dice)).toBeVisible();
    await expect(campoPersona(page)).toBeFocused();
    expect(await guardado()).toMatchObject({ motivoCancelacion: motivo });
  });

test.describe("escanear fuera del campo no entrega la solicitud", () => {
  const CONTROLES = {
    "«Deshacer»": ["button", "Deshacer"],
    "la casilla del que no se encontró": ["checkbox", /3319 no se encontró/],
    "«Quitar» de un apartado": ["button", "Quitar el 3320"],
    "el botón Entregar": ["button", /^Entregar \d/],
  } as const;
  for (const [nombre, [rol, name]] of Object.entries(CONTROLES))
    test(`con el cursor en ${nombre}`, async ({ page }) => {
      await persona();
      await libros();
      await solicitud(["3319", "8001"]);
      await abrir(page, deAna);
      await escanear(page, "3320");
      await apartado(page, "Cálculo")
        .getByRole("button", { name: "No lo lleva" })
        .click();
      await expect(listo(page)).toBeVisible();
      const control = page.getByRole(rol, { name }).first();
      await control.focus();
      await expect(control).toBeFocused();
      await escanear(page, "8002");
      await asentar(page);
      expect(await guardado()).toMatchObject({ estado: "pre_prestamo" });
      await expect(boton(page, "Deshacer")).toBeVisible();
      await expect(entregar(page)).toBeEnabled();
    });

  for (const name of ["No lo lleva", "No se encontró"])
    test(`con el cursor en «${name}»`, async ({ page }) => {
      await persona();
      await libros();
      await solicitud(["3319"]);
      await abrir(page, deAna);
      await boton(page, name).focus();
      await escanear(page, "3319");
      await asentar(page);
      await expect(boton(page, name)).toBeVisible();
      expect(await guardado()).toMatchObject({ estado: "pre_prestamo" });
    });
});

test("si vence con la pantalla abierta, lo escaneado sigue como préstamo directo", async ({
  page,
}) => {
  await persona();
  await libros();
  await solicitud(["3319", "8001"], { limiteRecogida: enMinutos(0.1) });
  await abrir(page, deAna);
  await escanear(page, "3320");
  await expect(page.getByText(/Es igual al 3319/)).toBeVisible();
  await expect(page.getByText(/^La solicitud 1 venció a la/)).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByText("El folio sale al entregar")).toBeVisible();
  await entregar(page).click();
  await expect(
    page.getByRole("dialog", { name: "Entregado, folio 2" }),
  ).toBeVisible();
  expect(await estado("8001")).toBe("disponible");
});

test("si la persona la cancela mientras tanto, se dice al seguir", async ({
  page,
}) => {
  await persona();
  await libros();
  const { id } = await solicitud(["3319"]);
  await abrir(page, deAna);
  await db.transaction(async (tx) => {
    await tx
      .update(prestamo)
      .set({
        estado: "cancelado",
        motivoCancelacion: "persona",
        cerradoEn: new Date(),
      })
      .where(eq(prestamo.id, id));
    await tx.update(prestamoItem).set({ vivo: false });
    await tx.update(ejemplar).set({ estado: "disponible" });
  });
  await escanear(page, "3319");
  await expect(page.getByText("La solicitud 1 se canceló")).toBeVisible();
  await expect(entregar(page)).toBeEnabled();
});

test("si solicita mientras se le presta, la entrega se rechaza y aparece su solicitud", async ({
  page,
}) => {
  await persona();
  await libros();
  await abrir(page, `${deAna}&utm=8001&modalidad=sala`);
  await expect(
    page.getByRole("paragraph").filter({ hasText: /^En sala, vence/ }),
  ).toBeVisible();
  await solicitud(["3319"]);
  await entregar(page).click();
  await expect(
    page.getByText("Acaba de solicitar en línea: folio 1."),
  ).toBeVisible();
  await expect(papeleta(page)).toContainText("Solicitud 1");
});

// ---------- Por recoger ----------

test.describe("«Por recoger» se actualiza sola", () => {
  const MINUTO = 61_000;
  test("cada minuto, sin tocar lo que se escribe ni el cursor", async ({
    page,
  }) => {
    await persona();
    await libros();
    await page.clock.install();
    await page.goto("/admin/prestamos?estado=pre_prestamo");
    await expect(page.getByText("No hay préstamos que mostrar.")).toBeVisible();
    const buscador = page.getByRole("searchbox");
    await buscador.pressSequentially("ana ru");
    await page.keyboard.press("ArrowLeft");
    await solicitud(["3319"]);
    await page.clock.runFor(MINUTO);
    await expect(page.getByRole("cell", { name: "Ana Ruiz" })).toBeVisible();
    await expect(buscador).toHaveValue("ana ru");
    await expect(buscador).toBeFocused();
    expect(
      await buscador.evaluate((e: HTMLInputElement) => e.selectionStart),
    ).toBe(5);
    await page.getByRole("link", { name: "Entregar" }).click();
    await expect(papeleta(page)).toContainText("Solicitud 1");
  });

  test("en el Resumen, y oculta no pide nada hasta que se vuelve a ver", async ({
    page,
  }) => {
    await persona();
    await libros();
    await page.clock.install();
    await page.goto("/admin");
    const vacio = page.getByText("No hay solicitudes por recoger.");
    await expect(vacio).toBeVisible();
    const poner = (oculta: boolean) =>
      page.evaluate((oculta) => {
        Object.defineProperty(document, "hidden", {
          configurable: true,
          get: () => oculta,
        });
        document.dispatchEvent(new Event("visibilitychange"));
      }, oculta);
    await poner(true);
    await solicitud(["3319"]);
    await page.clock.runFor(MINUTO);
    await asentar(page);
    await expect(vacio).toBeVisible();
    await poner(false);
    await expect(page.getByRole("cell", { name: "Ana Ruiz" })).toBeVisible();
    await expect(page.getByText(/quedan? \d+ min/)).toBeVisible();
  });
});

test("a 375 px cabe la entrega de una solicitud", async ({ page }, info) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await persona();
  await libros();
  await solicitud(["3319", "8001"]);
  await abrir(page, deAna);
  await escanear(page, "3320");
  await expect(page.getByText(/Es igual al 3319/)).toBeVisible();
  await cabe(page, [/^No lo lleva/, /^No se encontró/, /^Entregar/]);
  await page.screenshot({
    path: info.outputPath("solicitud.png"),
    fullPage: true,
  });
});

test("en una pantalla baja, con tres libros se ven la modalidad y el vencimiento junto a «Entregar»", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await persona();
  await libros();
  await solicitud(["3319", "8001", "8002"]);
  await abrir(page, deAna);
  for (const utm of ["3319", "8001", "8002"]) await escanear(page, utm);
  await expect(boton(page, "Entregar 3 libros")).toBeInViewport({ ratio: 1 });
  await expect(listo(page)).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath("tres.png") });
});

test("en una pantalla baja, lo que falta no queda bajo «Entregar»", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await persona();
  await libros();
  await solicitud(["3319", "8001"]);
  await abrir(page, deAna);
  await expect(entregar(page)).toBeInViewport({ ratio: 1 });
  await expect(boton(page, "No lo lleva").first()).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath("baja.png") });
});
