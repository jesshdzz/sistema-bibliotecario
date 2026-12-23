-- Orden ajustado a mano: los índices dependen del enum, y `trabajador` se convierte mientras la columna es texto.
DROP INDEX "user_numero_trabajador_uidx";--> statement-breakpoint
DROP INDEX "user_matricula_alumno_uidx";--> statement-breakpoint
ALTER TABLE "user" ALTER COLUMN "tipo_usuario" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "user" ALTER COLUMN "tipo_usuario" SET DEFAULT 'publico'::text;--> statement-breakpoint
ALTER TABLE "user" ALTER COLUMN "tipo_solicitado" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "user" ALTER COLUMN "tipo_solicitado" SET DEFAULT 'publico'::text;--> statement-breakpoint
-- La base no distingue a los profesores: todos quedan como empleado y el personal los corrige en /admin/usuarios.
UPDATE "user" SET "tipo_usuario" = 'empleado' WHERE "tipo_usuario" = 'trabajador';--> statement-breakpoint
UPDATE "user" SET "tipo_solicitado" = 'empleado' WHERE "tipo_solicitado" = 'trabajador';--> statement-breakpoint
DROP TYPE "public"."tipo_usuario";--> statement-breakpoint
CREATE TYPE "public"."tipo_usuario" AS ENUM('alumno', 'empleado', 'profesor', 'publico');--> statement-breakpoint
ALTER TABLE "user" ALTER COLUMN "tipo_usuario" SET DEFAULT 'publico'::"public"."tipo_usuario";--> statement-breakpoint
ALTER TABLE "user" ALTER COLUMN "tipo_usuario" SET DATA TYPE "public"."tipo_usuario" USING "tipo_usuario"::"public"."tipo_usuario";--> statement-breakpoint
ALTER TABLE "user" ALTER COLUMN "tipo_solicitado" SET DEFAULT 'publico'::"public"."tipo_usuario";--> statement-breakpoint
ALTER TABLE "user" ALTER COLUMN "tipo_solicitado" SET DATA TYPE "public"."tipo_usuario" USING "tipo_solicitado"::"public"."tipo_usuario";--> statement-breakpoint
CREATE UNIQUE INDEX "user_matricula_alumno_uidx" ON "user" USING btree ("matricula") WHERE "user"."tipo_usuario" = 'alumno';--> statement-breakpoint
CREATE UNIQUE INDEX "user_numero_trabajador_uidx" ON "user" USING btree ("numero_trabajador") WHERE "user"."tipo_usuario" in ('empleado', 'profesor');
