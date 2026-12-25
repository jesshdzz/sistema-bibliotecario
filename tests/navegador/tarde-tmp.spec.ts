import { expect, type Page, test } from "@playwright/test";
import { eq, isNotNull, ne, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { TipoUsuario } from "@/lib/usuarios";

const { categoria, ejemplar, parametro, prestamo, prestamoItem, titulo, user } =
  schema;
type Cookies = Parameters<ReturnType<Page["context"]>["addCookies"]>[0];

const CORREO = "personal@example.com";
const MATRICULA = "2022020011";
let cookies: Cookies;

test.beforeAll(async ({ playwright, baseURL }) => {
  await db.execute(sql`truncate parametro, "user" cascade`);
  await db.insert(parametro).values({
    clave: "biblioteca.horario",
    valor: [
      {
        dias: [1, 2, 3, 4, 5, 6, 7],
        desde: "00:00",
        fin: "23:59",
        modalidades: ["domicilio", "sala", "fotocopia"],
      },
    ],
  });
  const api = await playwright.request.newContext({ baseURL });
  const alta = await api.post("/api/auth/sign-up/email", {
    headers: { origin: baseURL ?? "" },
    data: {
      name: "Hilda Vargas",
      email: CORREO,
      password: "Prueba-Larga-2026!",
      tipoSolicitado: "publico",
    },
  });
  expect(alta.ok(), await alta.text()).toBe(true);
  await db
    .update(user)
    .set({ rol: "administrador" })
    .where(eq(user.email, CORREO));
  cookies = (await api.storageState()).cookies;
  await api.dispose();
});

test.beforeEach(async ({ context }) => {
  await db.execute(
    sql`truncate prestamo_item, prestamo, ejemplar, titulo, bitacora restart identity cascade`,
  );
  await db.delete(user).where(ne(user.email, CORREO));
  await context.addCookies(cookies);
  if (process.env.TARDE) await context.route("**/_next/static/**/*.js*", async (r) => { await new Promise((s) => setTimeout(s, 500)); await r.continue(); });
});
test.afterAll(() => db.$client.end());

// ---------- Ayudas ----------

async function persona(tipoUsuario: TipoUsuario = "alumno") {
  await db.insert(user).values({
    id: "ana",
    name: "Ana Ruiz",
    email: "ana@example.com",
    tipoUsuario,
    tipoSolicitado: tipoUsuario,
    ...(tipoUsuario === "alumno"
      ? { matricula: MATRICULA, carrera: "ICO", semestre: 7 }
      : { numeroTrabajador: "3141" }),
  });
}

const LIBROS = { "12931": "Cálculo de una variable", "8455": "Álgebra lineal" };
async function libros(estado: "disponible" | "prestado" = "disponible") {
  const [{ id: categoriaId }] = await db
    .select({ id: categoria.id })
    .from(categoria)
    .where(eq(categoria.nombre, "Libros y revistas"));
  const ids: string[] = [];
  for (const [numeroUtm, nombre] of Object.entries(LIBROS)) {
    const [t] = await db
      .insert(titulo)
      .values({ titulo: nombre, categoriaId })
      .returning();
    const [e] = await db
      .insert(ejemplar)
      .values({ tituloId: t.id, numeroUtm, estado })
      .returning();
    ids.push(e.id);
  }
  return ids;
}

async function prestados() {
  await persona();
  const ids = await libros("prestado");
  await db.transaction(async (tx) => {
    const [p] = await tx
      .insert(prestamo)
      .values({
        usuarioId: "ana",
        modalidad: "domicilio",
        estado: "activo",
        activadoEn: new Date(),
        venceEn: new Date("2100-01-01T16:00:00Z"),
        credencialRetenida: true,
      })
      .returning();
    await tx
      .insert(prestamoItem)
      .values(ids.map((ejemplarId) => ({ prestamoId: p.id, ejemplarId })));
  });
}

async function escanear(page: Page, codigo: string) {
  await page.keyboard.type(codigo, { delay: 2 });
  await page.keyboard.press("Enter");
}

async function tabHasta(page: Page, control: ReturnType<Page["getByRole"]>) {
  for (let i = 0; i < 40; i++) {
    if (await control.evaluate((e) => e === document.activeElement)) return;
    await page.keyboard.press("Tab");
  }
  throw new Error("No se llega con el tabulador.");
}

const campoEscaneo = (page: Page) =>
  page.getByLabel("Código de barras del libro (UTM)");
const campoPersona = (page: Page) => page.getByLabel(/^Escanea el QR/);
const campoLibro = (page: Page) =>
  page.getByLabel(/^Escanea (el código de barras|otro libro)/);
const papeleta = (page: Page) =>
  page.locator("section").filter({ hasText: "El folio sale al entregar" });
/** Lo que dice sobre «Entregar»; el botón lo repite en su pista. */
const porque = (page: Page, texto: string) =>
  papeleta(page).getByRole("paragraph").filter({ hasText: texto });
const botonEntregar = (page: Page) =>
  page.getByRole("button", { name: /^Entregar/ });
const entregados = () => db.$count(prestamo);
const devueltos = () =>
  db.$count(prestamoItem, isNotNull(prestamoItem.devueltoEn));
const asentar = (page: Page) => page.waitForTimeout(700);

/** Espera a que React atienda el campo de escaneo: lo que se teclea antes se pierde. */
async function abrir(page: Page, ruta: string) {
  await page.goto(ruta);
  await page.waitForFunction(() => {
    const campo = document.activeElement;
    return (
      campo?.matches("[data-escaneo]") &&
      Object.keys(campo).some((k) => k.startsWith("__reactProps$"))
    );
  });
}

async function listaParaEntregar(page: Page) {
  await libros();
  await abrir(page, "/admin/prestamos/nuevo?usuario=ana&utm=12931");
  // Sin check(): al elegirla, la opción se pliega y ya no habría qué comprobar.
  await page.getByRole("radio", { name: "A domicilio" }).click();
  await expect(page).toHaveURL(/modalidad=domicilio/);
}

// ---------- Préstamo ----------

test("un préstamo completo solo con teclado, como lo hace un lector", async ({
  page,
}) => {
  await persona();
  await libros();
  await abrir(page, "/admin/prestamos/nuevo");
  await expect(porque(page, "Falta la persona.")).toBeVisible();
  await escanear(page, `${MATRICULA}|ICO|7|ACTIVO|2027-08-15`);
  await expect(papeleta(page).getByText("Ana Ruiz")).toBeVisible();
  await expect(
    papeleta(page).getByText("Alumno · Ingeniería en Computación"),
  ).toBeVisible();

  await expect(campoLibro(page)).toBeFocused();
  await escanear(page, "12931");
  await expect(
    page.getByText("Entró a la papeleta. Lleva 1 de 3."),
  ).toBeVisible();
  await escanear(page, "8455");
  await expect(
    page.getByText("Entró a la papeleta. Lleva 2 de 3."),
  ).toBeVisible();
  await expect(papeleta(page).getByText("Álgebra lineal")).toBeVisible();
  await expect(porque(page, "Falta elegir cómo se lo lleva.")).toBeVisible();

  const domicilio = page.getByRole("radio", { name: /^A domicilio Vence/ });
  await tabHasta(page, domicilio);
  await page.keyboard.press("Space");
  await expect(
    page.getByRole("button", { name: "Cambiar modalidad" }),
  ).toBeVisible();
  await expect(campoLibro(page)).toBeFocused();
  await expect(papeleta(page).getByText("Todo listo.")).toBeVisible();

  const credencial = page.getByRole("checkbox", { name: /se queda con su/ });
  await tabHasta(page, credencial);
  await page.keyboard.press("Space");
  await expect(credencial).toBeChecked();
  await expect(campoLibro(page)).toBeFocused();

  await tabHasta(page, page.getByRole("button", { name: "Entregar 2 libros" }));
  await page.keyboard.press("Space");
  const resumen = page.getByRole("dialog", { name: "Entregado, folio 1" });
  await expect(resumen).toBeVisible();
  await expect(resumen).toContainText(
    /Ana Ruiz \(2022020011\) se lleva 2 libros a domicilio\. Los devuelve .+ a las? \d+:\d\d [ap]\.m\./,
  );
  await expect(resumen).toContainText("Guarda su credencial");

  const [p] = await db.select().from(prestamo);
  expect(p).toMatchObject({
    usuarioId: "ana",
    modalidad: "domicilio",
    estado: "activo",
    credencialRetenida: true,
  });
  expect(await db.$count(prestamoItem)).toBe(2);
});

test("el resumen: un escaneo no lo cierra; de ahí se sigue o se sale", async ({
  page,
}) => {
  await prestados();
  await page.goto("/admin/prestamos/nuevo?entregado=1");
  const resumen = page.getByRole("dialog");
  const otro = resumen.getByRole("button", { name: "Hacer otro préstamo" });
  await expect(otro).toBeFocused();
  await escanear(page, MATRICULA);
  await expect(resumen).toBeVisible();
  const imprimir = resumen.getByRole("button", { name: "Imprimir ticket" });
  await expect(imprimir).toHaveAttribute("aria-disabled", "true");
  await imprimir.click({ force: true });
  await expect(resumen).toBeVisible();

  await otro.click();
  await expect(resumen).toBeHidden();
  await expect(campoPersona(page)).toBeFocused();
  await expect(page).toHaveURL(/\/prestamos\/nuevo$/);

  await page.goto("/admin/prestamos/nuevo?entregado=1");
  await expect(otro).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(resumen).toBeHidden();
  await expect(campoPersona(page)).toBeFocused();

  await page.goto("/admin/prestamos/nuevo?entregado=1");
  await resumen.getByRole("link", { name: "Salir" }).click();
  await expect(page).toHaveURL(/\/admin\/prestamos$/);
});

test.describe("escanear fuera del campo no entrega", () => {
  const CONTROLES = {
    "la modalidad marcada": ["radio", /^A domicilio/],
    "otra modalidad": ["radio", /^En sala/],
    "la credencial": ["checkbox", /se queda con su credencial/],
    "el botón Entregar": ["button", /^Entregar/],
    "el botón Quitar": ["button", "Quitar el 12931"],
    "el botón de sonido": ["button", "Con sonido"],
  } as const;
  for (const [nombre, [rol, name]] of Object.entries(CONTROLES))
    test(`con el cursor en ${nombre}`, async ({ page }) => {
      await persona();
      await listaParaEntregar(page);
      await page.getByRole("button", { name: "Cambiar modalidad" }).click();
      const control = page.getByRole(rol, { name });
      await control.focus();
      await expect(control).toBeFocused();
      await escanear(page, "8455");
      await asentar(page);
      expect(await entregados()).toBe(0);
      await expect(
        papeleta(page).getByText("Cálculo de una variable"),
      ).toBeVisible();
      await expect(botonEntregar(page)).toBeEnabled();
    });

  test("con el cursor en la fecha de un profesor", async ({ page }) => {
    await persona("profesor");
    await listaParaEntregar(page);
    await expect(porque(page, "Falta la fecha de devolución.")).toBeVisible();
    const fecha = page.getByLabel(/Qué día lo devuelve/);
    await fecha.fill(
      new Date(Date.now() + 86_400_000).toISOString().slice(0, 10),
    );
    await expect(papeleta(page).getByText("Todo listo.")).toBeVisible();
    await expect(
      papeleta(page).getByText("Al cierre de ese día. A domicilio"),
    ).toBeVisible();
    await expect(
      page.getByRole("radio", { name: /^A domicilio Vence el .+, al cierre$/ }),
    ).toBeChecked();
    await fecha.focus();
    await page.keyboard.press("Enter");
    await escanear(page, "8455");
    await asentar(page);
    expect(await entregados()).toBe(0);
    // Al elegir la fecha, el cursor se queda ahí.
    await expect(fecha).toBeFocused();
  });

  test("con todo listo, Enter en el campo vacío tampoco", async ({ page }) => {
    await persona();
    await listaParaEntregar(page);
    await expect(campoLibro(page)).toBeFocused();
    await page.keyboard.press("Enter");
    await asentar(page);
    expect(await entregados()).toBe(0);
  });
});

test("al marcar una opción del préstamo, el cursor vuelve al escaneo", async ({
  page,
}) => {
  await persona();
  await listaParaEntregar(page);
  await expect(campoLibro(page)).toBeFocused();
  const cambiar = page.getByRole("button", { name: "Cambiar modalidad" });
  for (const name of [/^A domicilio/, /^En sala/]) {
    await cambiar.click();
    await page.getByRole("radio", { name }).click();
    await expect(cambiar).toBeVisible();
    await expect(campoLibro(page)).toBeFocused();
  }
  await expect(page).toHaveURL(/modalidad=sala/);
  await page.getByRole("checkbox", { name: /se queda con su/ }).click();
  await expect(campoLibro(page)).toBeFocused();
  await page.getByRole("button", { name: "Quitar el 12931" }).click();
  await expect(page.getByText("Libro quitado")).toBeVisible();
  await expect(porque(page, "Falta al menos un libro.")).toBeVisible();
  await expect(campoLibro(page)).toBeFocused();
  await page.getByRole("button", { name: "Volver a ponerlo" }).click();
  await expect(page.getByText("Lleva 1 de 3", { exact: true })).toBeVisible();
  await expect(campoLibro(page)).toBeFocused();
});

test("dos libros escaneados seguidos entran los dos aunque el servidor tarde", async ({
  page,
}) => {
  await persona();
  await libros();
  await abrir(page, "/admin/prestamos/nuevo?usuario=ana");
  await page.route("**/admin/prestamos/nuevo?**", async (ruta) => {
    await new Promise((r) => setTimeout(r, 500));
    await ruta.continue();
  });
  await escanear(page, "12931");
  await page.waitForTimeout(100);
  await escanear(page, "8455");
  await expect(page.getByText("Lleva 2 de 3", { exact: true })).toBeVisible();
});

test("«Entregar» bloqueado no hace nada y dice por qué; lo rechazado no entra", async ({
  page,
}) => {
  await persona();
  await libros();
  await abrir(page, "/admin/prestamos/nuevo?usuario=ana");
  await escanear(page, "77");
  await expect(
    page.getByText("No hay ningún libro con el número 77"),
  ).toBeVisible();
  await escanear(page, "12931");
  await expect(page.getByText("Lleva 1 de 3", { exact: true })).toBeVisible();
  await expect(page.getByText("número 77")).toBeHidden();
  await escanear(page, "12931");
  await expect(page.getByText("Ya está en la papeleta")).toBeVisible();
  await expect(page.getByText("Lleva 1 de 3", { exact: true })).toBeVisible();
  const boton = botonEntregar(page);
  await expect(boton).toHaveAttribute("aria-disabled", "true");
  await expect(porque(page, "Falta elegir cómo se lo lleva.")).toBeVisible();
  await boton.focus();
  await page.keyboard.press("Space");
  await boton.click({ force: true });
  await asentar(page);
  expect(await entregados()).toBe(0);
  await expect(page.getByText(/Datos no válidos/)).toBeHidden();
});

test("dos personas con el mismo nombre: se ven las dos y se elige con las flechas", async ({
  page,
}) => {
  await persona();
  await db.insert(user).values({
    id: "ana2",
    name: "Ana Ruiz",
    email: "ruiz.ana@example.com",
    tipoUsuario: "alumno",
    tipoSolicitado: "alumno",
    matricula: "2024010207",
    carrera: "IA",
    semestre: 3,
  });
  await abrir(page, "/admin/prestamos/nuevo");
  await page.keyboard.type("ruiz an", { delay: 30 });
  await expect(page.getByText(/se llaman igual/)).toBeVisible();
  await expect(page.getByRole("option")).toHaveCount(2);
  await expect(page.getByRole("option").nth(1)).toContainText(
    /Ingeniería en Alimentos.*2024010207/,
  );
  await page.keyboard.press("Enter");
  await expect(page.getByRole("option")).toHaveCount(2);
  await expect(campoPersona(page)).toHaveValue("ruiz an");
  await expect(page).toHaveURL(/\/nuevo$/);

  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("option", { selected: true })).toContainText(
    "2024010207",
  );
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/usuario=ana2/);
  await expect(campoLibro(page)).toBeFocused();
});

test("en el campo de la persona, un libro o alguien sin cuenta se dicen", async ({
  page,
}) => {
  await libros();
  await abrir(page, "/admin/prestamos/nuevo");
  await escanear(page, "12931");
  await expect(page.getByText("Primero la persona")).toBeVisible();
  await expect(
    page.getByText("12931 es un libro: Cálculo de una variable."),
  ).toBeVisible();
  await escanear(page, "2020010101");
  await expect(
    page.getByText("No hay ninguna cuenta con «2020010101»"),
  ).toBeVisible();
  await expect(page.getByText("Primero la persona")).toBeHidden();
  await expect(campoPersona(page)).toBeFocused();
});

test("un libro por su título: se elige el ejemplar que se tiene en la mano", async ({
  page,
}) => {
  await persona();
  const [algebra] = await libros();
  const [e] = await db.select().from(ejemplar).where(eq(ejemplar.id, algebra));
  await db.insert(ejemplar).values([
    { tituloId: e.tituloId, numeroUtm: "8456" },
    { tituloId: e.tituloId, numeroUtm: "8457", estado: "prestado" },
  ]);
  await abrir(page, "/admin/prestamos/nuevo?usuario=ana");
  await page.keyboard.type("algebra", { delay: 30 });
  await expect(page.getByRole("option")).toHaveText([
    "8455",
    "8456",
    "8457 prestado",
  ]);
  await page.getByRole("option", { name: "8457" }).click({ force: true });
  await expect(page.getByRole("option")).toHaveCount(3);
  await page.getByRole("option", { name: "8456" }).click();
  await expect(papeleta(page).getByText("8456")).toBeVisible();
  await expect(page.getByRole("option")).toHaveCount(0);
  await expect(campoLibro(page)).toBeFocused();
  await expect(campoLibro(page)).toHaveValue("");

  await page.keyboard.type("calculo", { delay: 5 });
  await page.keyboard.press("Enter");
  await expect(papeleta(page).getByText("12931")).toBeVisible();

  await escanear(page, "zzzz");
  await expect(page.getByText("No hay ningún libro con «zzzz»")).toBeVisible();
});

test("escanear una credencial en el campo de libros dice de quién es", async ({
  page,
}) => {
  await persona();
  await db.insert(user).values({
    id: "luis",
    name: "Luis Soto",
    email: "luis@example.com",
    tipoUsuario: "alumno",
    tipoSolicitado: "alumno",
    matricula: "2023030042",
    carrera: "IA",
    semestre: 3,
  });
  await abrir(page, "/admin/prestamos/nuevo?usuario=ana");
  await escanear(page, MATRICULA);
  await expect(page.getByText("Es la misma credencial")).toBeVisible();
  await escanear(page, "2023030042|IA|3|ACTIVO");
  await expect(
    page.getByText("Es la credencial de Luis Soto, 2023030042"),
  ).toBeVisible();
  await page.getByRole("link", { name: "Empezar uno para esa" }).click();
  await expect(papeleta(page).getByText("Luis Soto")).toBeVisible();
});

test("un libro de Consulta no sale a domicilio, y el aviso deja resolverlo", async ({
  page,
}) => {
  await persona();
  await listaParaEntregar(page);
  const [consulta] = await db
    .select({ id: categoria.id })
    .from(categoria)
    .where(eq(categoria.nombre, "Consulta"));
  const [t] = await db
    .insert(titulo)
    .values({ titulo: "Diccionario mixteco", categoriaId: consulta.id })
    .returning();
  await db.insert(ejemplar).values({ tituloId: t.id, numeroUtm: "18518" });

  await escanear(page, "18518");
  const cambiar = page.getByRole("button", { name: "Cambiar a «En sala»" });
  await expect(cambiar).toBeVisible();
  await expect(botonEntregar(page)).toHaveAttribute("aria-disabled", "true");
  await expect(
    page.getByRole("radio", { name: /^A domicilio/ }),
  ).toBeDisabled();
  await cambiar.click();
  await expect(papeleta(page).getByText("Todo listo.")).toBeVisible();
  await expect(page).toHaveURL(/modalidad=sala/);
  await expect(campoLibro(page)).toBeFocused();
  await botonEntregar(page).click();
  await expect(page.getByRole("dialog")).toContainText(
    "se lleva 2 libros para usarlos en sala",
  );
  await expect(page.getByRole("dialog")).toContainText(
    "Devuélvele su credencial.",
  );
});

test.describe("en una pantalla baja", () => {
  test.use({ viewport: { width: 1366, height: 768 } });

  test("con tres libros, «Entregar» y la fecha quedan a la vista", async ({
    page,
  }) => {
    await persona();
    await listaParaEntregar(page);
    const [{ tituloId }] = await db.select().from(ejemplar).limit(1);
    await db.insert(ejemplar).values({ tituloId, numeroUtm: "9001" });
    await escanear(page, "8455");
    await escanear(page, "9001");
    await expect(page.getByText(/Lleva 3 de 3\.$/)).toBeVisible();
    await expect(botonEntregar(page)).toBeInViewport({ ratio: 1 });
    await expect(
      page.getByRole("heading", { name: /^A domicilio, vence .+ [ap]\.m\.$/ }),
    ).toBeInViewport({ ratio: 1 });
  });
});

test("con un préstamo sin devolver no hay pasos siguientes: lleva a la devolución", async ({
  page,
}) => {
  await prestados();
  await page.goto("/admin/prestamos/nuevo?usuario=ana");
  await expect(
    page.getByText(/^Tiene 2 libros sin devolver, préstamo 1\. Vence el/),
  ).toBeVisible();
  await expect(page.getByRole("combobox")).toHaveCount(0);
  await page.getByRole("link", { name: "Registrar su devolución" }).click();
  await expect(page).toHaveURL(/devoluciones\?folio=1/);
});

// ---------- Devolución ----------

test("una devolución completa solo con teclado, como la hace un lector", async ({
  page,
}) => {
  await prestados();
  await abrir(page, "/admin/devoluciones");
  await escanear(page, "12931");
  await expect(page.getByRole("heading", { name: "Préstamo" })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /12931/ })).toBeChecked();
  await expect(page.getByText("Queda 1 libro por devolver.")).toBeVisible();
  await escanear(page, "8455");
  await expect(page.getByRole("checkbox", { name: /8455/ })).toBeChecked();

  const credencial = page.getByRole("checkbox", { name: /entregó su/ });
  await tabHasta(page, credencial);
  await page.keyboard.press("Space");
  await expect(campoEscaneo(page)).toBeFocused();
  await tabHasta(
    page,
    page.getByRole("button", { name: "Registrar devolución de 2 libros" }),
  );
  await page.keyboard.press("Space");
  await expect(page.getByText("Préstamo 1 cerrado.")).toBeVisible();
  await expect(campoEscaneo(page)).toBeFocused();
  const [p] = await db.select().from(prestamo);
  expect(p).toMatchObject({ estado: "devuelto", credencialRetenida: false });
});

async function listaParaDevolver(page: Page) {
  await prestados();
  await abrir(page, "/admin/devoluciones?utm=12931&utm=8455");
  await page.getByRole("radio", { name: "Dañado" }).first().click();
  await page.getByLabel(/Qué daño tiene/).fill("Pasta desprendida");
  await expect(
    page.getByRole("button", { name: /Registrar devolución de 2/ }),
  ).toBeEnabled();
}

test.describe("escanear fuera del campo no devuelve", () => {
  const CONTROLES = {
    "la casilla de un libro": ["checkbox", /12931/],
    Bueno: ["radio", "Bueno"],
    Dañado: ["radio", "Dañado"],
    "la nota": ["textbox", /Qué daño tiene/],
    "la credencial": ["checkbox", /entregó su credencial/],
    "el botón Registrar devolución": ["button", /Registrar devolución de/],
    "el botón Buscar": ["button", "Buscar"],
  } as const;
  for (const [nombre, [rol, name]] of Object.entries(CONTROLES))
    test(`con el cursor en ${nombre}`, async ({ page }) => {
      await listaParaDevolver(page);
      const control = page.getByRole(rol, { name }).first();
      await control.focus();
      await expect(control).toBeFocused();
      await escanear(page, "8455");
      await asentar(page);
      expect(await devueltos()).toBe(0);
      await expect(
        page.getByRole("button", { name: /Registrar devolución de 2/ }),
      ).toBeEnabled();
    });
});

test("al marcar una opción de la devolución, el cursor vuelve al escaneo", async ({
  page,
}) => {
  await listaParaDevolver(page);
  await expect(page.getByLabel(/Qué daño tiene/)).toBeFocused();
  for (const [rol, name] of [
    ["radio", "Bueno"],
    ["radio", "Dañado"],
    ["checkbox", /entregó su credencial/],
    ["checkbox", /12931/],
  ] as const) {
    await page.getByRole(rol, { name }).first().click();
    await expect(campoEscaneo(page)).toBeFocused();
  }
});

test("escanear el segundo libro con una nota a medio escribir no la borra ni registra", async ({
  page,
}) => {
  await prestados();
  await abrir(page, "/admin/devoluciones");
  await escanear(page, "12931");
  await page.getByRole("radio", { name: "Dañado" }).click();
  const nota = page.getByLabel(/Qué daño tiene/);
  await nota.click();
  await page.keyboard.type("Pasta des");

  await escanear(page, "8455");
  await asentar(page);
  await expect(nota).toHaveValue("Pasta des8455");
  await expect(nota).toBeFocused();
  expect(await devueltos()).toBe(0);
  await nota.fill("Pasta des");

  await campoEscaneo(page).click();
  await escanear(page, "8455");
  await expect(page.getByRole("checkbox", { name: /8455/ })).toBeChecked();
  await expect(nota).toHaveValue("Pasta des");

  await escanear(page, "77");
  await expect(page.getByText("ejemplar con el número 77")).toBeVisible();
  await expect(nota).toHaveValue("Pasta des");
  await expect(page.getByRole("checkbox", { name: /8455/ })).toBeChecked();
  expect(await devueltos()).toBe(0);
});

test("devolución parcial con daño: la nota llega a quien revisa y la credencial se marca después", async ({
  page,
}) => {
  await prestados();
  await abrir(page, "/admin/devoluciones?utm=12931");
  await page.getByRole("radio", { name: "Dañado" }).click();
  await page.getByLabel(/Qué daño tiene/).fill("Pasta desprendida");
  await page
    .getByRole("button", { name: "Registrar devolución de 1 libro" })
    .click();
  await expect(page.getByText("Queda 1 libro del préstamo 1.")).toBeVisible();

  await page.goto("/admin");
  await expect(page.getByRole("cell", { name: "Pasta des" })).toBeVisible();
  await page.getByRole("link", { name: "Revisar" }).click();
  await expect(
    page.getByText(/Devuelto con daño el .*, préstamo 1: Pasta/),
  ).toBeVisible();

  await abrir(page, "/admin/devoluciones");
  await escanear(page, "12931");
  await expect(
    page.getByText("El 12931 no está en préstamo: está en reparación"),
  ).toBeVisible();
  await escanear(page, "8455");
  await expect(page.getByText(/Devuelto el/)).toBeVisible();
  await page
    .getByRole("button", { name: "Registrar devolución de 1 libro" })
    .click();
  await expect(page.getByText(/La credencial de Ana Ruiz sigue/)).toBeVisible();
  await page.getByRole("link", { name: "su ficha" }).click();
  await page.getByRole("button", { name: "Marcar como entregada" }).click();
  await expect(page.getByText("Credencial entregada.")).toBeVisible();
  // En el historial no hay nada que hacer: sin columna de acciones.
  await expect(page.getByRole("columnheader", { name: "Folio" })).toBeVisible();
  await expect(
    page.getByRole("columnheader", { name: "Acciones" }),
  ).toHaveCount(0);
  const [p] = await db.select().from(prestamo);
  expect(p).toMatchObject({ estado: "devuelto", credencialRetenida: false });
});

// ---------- Celular ----------

async function cabe(page: Page, botones: RegExp[]) {
  const ancho = page.viewportSize()?.width ?? 0;
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(ancho);
  for (const name of botones) {
    const caja = await page.getByRole("button", { name }).boundingBox();
    expect(caja, String(name)).not.toBeNull();
    expect(caja?.x).toBeGreaterThanOrEqual(0);
    expect((caja?.x ?? 0) + (caja?.width ?? 0)).toBeLessThanOrEqual(ancho);
  }
}

test.describe("a 375 px", () => {
  test.use({ viewport: { width: 375, height: 740 } });

  test("el préstamo", async ({ page }, info) => {
    await persona();
    await listaParaEntregar(page);
    await page.getByRole("button", { name: "Cambiar modalidad" }).click();
    await cabe(page, [/^Quitar/, /^Entregar/]);
    // Cada paso ocupa su columna: su pregunta cabe en un renglón.
    const pregunta = page.getByRole("heading", { name: "¿Cómo se lo lleva?" });
    expect((await pregunta.boundingBox())?.height).toBeLessThan(40);
    await page.screenshot({
      path: info.outputPath("prestamo.png"),
      fullPage: true,
    });
    await abrir(page, "/admin/prestamos/nuevo");
    await page.keyboard.type("ana", { delay: 30 });
    await expect(page.getByRole("option")).toHaveCount(1);
    await cabe(page, []);
    await page.screenshot({
      path: info.outputPath("sugerencias.png"),
      fullPage: true,
    });
  });

  test("el resumen", async ({ page }, info) => {
    await prestados();
    await page.goto("/admin/prestamos/nuevo?entregado=1");
    await expect(page.getByRole("dialog")).toBeVisible();
    await cabe(page, [/^Imprimir ticket/, /^Hacer otro préstamo/]);
    await asentar(page);
    await page.screenshot({ path: info.outputPath("resumen.png") });
  });

  test("la devolución", async ({ page }, info) => {
    await listaParaDevolver(page);
    await cabe(page, [/^Buscar$/, /^Registrar devolución/]);
    await page.screenshot({
      path: info.outputPath("devolucion.png"),
      fullPage: true,
    });
  });
});

test("a 360 px se ven las tres modalidades por tipo de usuario", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/admin/configuracion?seccion=prestamos");
  const tabla = page.getByRole("table");
  const marco = await tabla.locator("..").boundingBox();
  for (const modalidad of ["A domicilio", "En sala", "Fotocopia"]) {
    const caja = await tabla
      .getByRole("columnheader", { name: modalidad })
      .boundingBox();
    expect((caja?.x ?? 999) + (caja?.width ?? 0)).toBeLessThanOrEqual(
      (marco?.x ?? 0) + (marco?.width ?? 0),
    );
  }
  await cabe(page, []);
  await page.screenshot({
    path: info.outputPath("modalidades.png"),
    fullPage: true,
  });
});
