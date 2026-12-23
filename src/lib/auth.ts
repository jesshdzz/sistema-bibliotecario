import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { db, schema } from "@/db";
import { getCarreras } from "./carreras";
import { CONTRASENA, errorContrasena } from "./contrasena";
import { getParametro } from "./parametros";
import { datosRegistro, nombreRegistro } from "./registro";

const registroInvalido = (message?: string) =>
  new APIError("BAD_REQUEST", { message, code: "REGISTRO_INVALIDO" });

// Endpoints que fijan una contraseña nueva y el campo del cuerpo que la trae
const CAMPO_CONTRASENA_NUEVA: Record<string, string> = {
  "/sign-up/email": "password",
  "/reset-password": "newPassword",
  "/change-password": "newPassword",
};

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema, transaction: true }),
  // Sin verificación de correo: no hay SMTP
  emailAndPassword: {
    enabled: true,
    minPasswordLength: CONTRASENA.min,
    maxPasswordLength: CONTRASENA.max,
  },
  rateLimit: {
    // shortcut: rate limit en memoria, por instancia; pasar a storage "database" si se escala a varias réplicas
    customRules: {
      "/sign-in/email": { window: 60, max: 30 },
      "/sign-up/email": { window: 60, max: 30 },
    },
  },
  advanced: {
    ipAddress: {
      // Sin proxies de confianza, un X-Forwarded-For con varios saltos se ignora y todos comparten un cupo
      trustedProxies: process.env.TRUSTED_PROXIES?.split(",")
        .map((proxy) => proxy.trim())
        .filter(Boolean),
    },
  },
  user: {
    additionalFields: {
      rol: {
        type: [
          "usuario",
          "bibliotecario",
          "administrador_bibliotecario",
          "administrador",
          "consulta",
        ],
        input: false,
      },
      tipoUsuario: {
        type: ["alumno", "empleado", "profesor", "publico"],
        input: false,
      },
      estatus: { type: ["activo", "baja"], required: false, input: false },
      tipoSolicitado: {
        type: ["alumno", "empleado", "profesor", "publico"],
        required: false,
        input: true,
      },
      matricula: { type: "string", required: false, input: true },
      carrera: { type: "string", required: false, input: true },
      semestre: { type: "number", required: false, input: true },
      numeroTrabajador: { type: "string", required: false, input: true },
    },
  },
  // No hay UI para editar el perfil; así nadie cambia lo declarado ni el tipo.
  disabledPaths: ["/update-user"],
  // Reglas de src/lib/contrasena.ts (better-auth solo valida la longitud).
  // Las cuentas existentes siguen entrando con su contraseña.
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      const campo = CAMPO_CONTRASENA_NUEVA[ctx.path];
      if (!campo) return;
      const contrasena: unknown = ctx.body?.[campo];
      const error =
        typeof contrasena === "string"
          ? errorContrasena(contrasena)
          : undefined;
      if (error)
        throw new APIError("BAD_REQUEST", {
          message: error,
          code: "CONTRASENA_DEBIL",
        });
    }),
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const n = nombreRegistro(user.name);
          if ("error" in n) throw registroInvalido(n.error);
          const r = datosRegistro(user, {
            dominios: {
              alumno: await getParametro("registro.dominios_alumno"),
              trabajador: await getParametro("registro.dominios_trabajador"),
            },
            carreras: await getCarreras(),
          });
          if ("error" in r) throw registroInvalido(r.error);
          return {
            data: {
              ...user,
              ...r.datos,
              name: n.nombre,
              rol: "usuario",
              tipoUsuario: "publico",
            },
          };
        },
      },
    },
  },
  plugins: [nextCookies()],
});
