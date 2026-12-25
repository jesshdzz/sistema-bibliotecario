import { defineConfig } from "@playwright/test";

// `pnpm test:navegador`: compila la aplicación y la prueba en Chrome contra su propia base, que borra y
// vuelve a crear. No lee DATABASE_URL, para no tocar la base de desarrollo.
const PUERTO = 3217;
const URL = `http://localhost:${PUERTO}`;
process.env.DATABASE_URL =
  process.env.DATABASE_URL_NAVEGADOR ??
  "postgres://biblioteca:biblioteca_dev@localhost:5432/biblioteca_navegador_test";

export default defineConfig({
  testDir: "tests/navegador",
  workers: 1,
  forbidOnly: !!process.env.CI,
  use: { baseURL: URL, channel: "chrome", locale: "es-MX" },
  webServer: {
    command: `next build && node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON tests/navegador/preparar.ts && next start -p ${PUERTO}`,
    url: `${URL}/iniciar-sesion`,
    timeout: 180_000,
    env: {
      DATABASE_URL: process.env.DATABASE_URL,
      BETTER_AUTH_SECRET: "pruebas-pruebas-pruebas-pruebas-123456",
      BETTER_AUTH_URL: URL,
    },
  },
});
