import { expect, type Page, type PlaywrightTestArgs } from "@playwright/test";
import { eq, ne, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { TipoUsuario } from "@/lib/usuarios";

const { parametro, user } = schema;
type Playwright = {
  request: {
    newContext: (o: {
      baseURL?: string;
    }) => Promise<PlaywrightTestArgs["request"]>;
  };
};

const CORREO = "personal@example.com";
export const MATRICULA = "2022020011";

/** Biblioteca siempre abierta y una cuenta de administrador; devuelve su sesión. */
export async function prepararPersonal(
  playwright: Playwright,
  baseURL?: string,
) {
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
  const { cookies } = await api.storageState();
  await api.dispose();
  return cookies;
}

/** Deja solo la cuenta del personal. */
export async function vaciar() {
  await db.execute(
    sql`truncate prestamo_item, prestamo, ejemplar, titulo, bitacora restart identity cascade`,
  );
  await db.delete(user).where(ne(user.email, CORREO));
}

export async function persona(tipoUsuario: TipoUsuario = "alumno") {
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

export async function escanear(page: Page, codigo: string) {
  await page.keyboard.type(codigo, { delay: 2 });
  await page.keyboard.press("Enter");
}

export async function tabHasta(
  page: Page,
  control: ReturnType<Page["getByRole"]>,
) {
  for (let i = 0; i < 40; i++) {
    if (await control.evaluate((e) => e === document.activeElement)) return;
    await page.keyboard.press("Tab");
  }
  throw new Error("No se llega con el tabulador.");
}

export const campoPersona = (page: Page) => page.getByLabel(/^Escanea el QR/);
export const campoLibro = (page: Page) =>
  page.getByLabel(/^Escanea (el código de barras|otro libro)/);
export const asentar = (page: Page) => page.waitForTimeout(700);

export async function abrir(page: Page, ruta: string) {
  await page.goto(ruta);
  await page.waitForFunction(() => {
    const campo = document.activeElement;
    return (
      campo?.matches("[data-escaneo]") &&
      Object.keys(campo).some((k) => k.startsWith("__reactProps$"))
    );
  });
}

/** Nada se sale de la pantalla, y estos botones se ven completos. */
export async function cabe(page: Page, botones: RegExp[]) {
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
