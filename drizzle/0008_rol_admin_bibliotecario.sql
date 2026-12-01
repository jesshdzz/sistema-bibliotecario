ALTER TYPE "public"."rol_usuario" ADD VALUE 'administrador_bibliotecario' BEFORE 'administrador';--> statement-breakpoint
ALTER TABLE "titulo" ADD COLUMN "carrera" text;