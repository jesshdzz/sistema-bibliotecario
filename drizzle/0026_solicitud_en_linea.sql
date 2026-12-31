CREATE TYPE "public"."motivo_cancelacion" AS ENUM('persona', 'no_recogida', 'suspension', 'no_entregada');--> statement-breakpoint
ALTER TABLE "ejemplar" ADD COLUMN "no_encontrado_en" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "prestamo" ADD COLUMN "motivo_cancelacion" "motivo_cancelacion";--> statement-breakpoint
ALTER TABLE "ejemplar" ADD CONSTRAINT "ejemplar_no_encontrado_no_disponible" CHECK ("ejemplar"."no_encontrado_en" is null or "ejemplar"."estado" = 'no_disponible');--> statement-breakpoint
ALTER TABLE "prestamo" ADD CONSTRAINT "prestamo_cancelado_con_motivo" CHECK (("prestamo"."estado" = 'cancelado') = ("prestamo"."motivo_cancelacion" is not null));