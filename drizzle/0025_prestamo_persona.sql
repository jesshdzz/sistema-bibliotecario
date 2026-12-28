ALTER TABLE "prestamo" ADD COLUMN "tipo_usuario" "tipo_usuario";--> statement-breakpoint
ALTER TABLE "prestamo" ADD COLUMN "carrera" text;--> statement-breakpoint
ALTER TABLE "prestamo" ADD COLUMN "semestre" integer;--> statement-breakpoint
-- Los ya entregados: lo que la bitácora anotó de la persona al entregar.
UPDATE "prestamo" SET
  "tipo_usuario" = ("bitacora"."despues"->>'tipoUsuario')::"tipo_usuario",
  "carrera" = "bitacora"."despues"->>'carrera',
  "semestre" = ("bitacora"."despues"->>'semestre')::integer
FROM "bitacora"
WHERE "bitacora"."entidad" = 'prestamo' AND "bitacora"."accion" = 'entregar' AND "bitacora"."entidad_id" = "prestamo"."id"::text;--> statement-breakpoint
-- El UPDATE deja pendientes los disparadores diferidos de la 0017, y con ellos no se puede alterar la tabla.
SET CONSTRAINTS ALL IMMEDIATE;--> statement-breakpoint
ALTER TABLE "prestamo" ADD CONSTRAINT "prestamo_entregado_con_tipo" CHECK ("prestamo"."activado_en" is null or "prestamo"."tipo_usuario" is not null);