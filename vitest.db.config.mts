import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Pruebas de integración contra PostgreSQL: `pnpm test:db`. No leen DATABASE_URL, para no tocar la base
// de desarrollo. DATABASE_URL_TEST solo hace falta si la base no está en el contenedor de compose.yaml.
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["tests/db/**/*.test.ts"],
    globalSetup: "tests/db/preparar.ts",
    // Todos los archivos comparten la misma base.
    fileParallelism: false,
    // Borrar una base espera a que PostgreSQL escriba en disco todo lo que dejaron las pruebas: hasta 11 s.
    hookTimeout: 60_000,
    env: {
      DATABASE_URL:
        process.env.DATABASE_URL_TEST ??
        "postgres://biblioteca:biblioteca_dev@localhost:5432/biblioteca_test",
    },
  },
});
