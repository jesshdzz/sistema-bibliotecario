CREATE TABLE "prestamo_heredado" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"titulo_id" uuid NOT NULL,
	"ejemplar_id" uuid,
	"modalidad" "modalidad_prestamo",
	"tipo_usuario" "tipo_usuario",
	"prestado_en" timestamp with time zone NOT NULL,
	"devuelto_en" timestamp with time zone,
	CONSTRAINT "prestamo_heredado_fechas" CHECK ("prestamo_heredado"."devuelto_en" is null or "prestamo_heredado"."devuelto_en" >= "prestamo_heredado"."prestado_en")
);
--> statement-breakpoint
ALTER TABLE "prestamo_heredado" ADD CONSTRAINT "prestamo_heredado_titulo_id_titulo_id_fk" FOREIGN KEY ("titulo_id") REFERENCES "public"."titulo"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prestamo_heredado" ADD CONSTRAINT "prestamo_heredado_ejemplar_id_ejemplar_id_fk" FOREIGN KEY ("ejemplar_id") REFERENCES "public"."ejemplar"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "prestamo_heredado_titulo_idx" ON "prestamo_heredado" USING btree ("titulo_id");--> statement-breakpoint
CREATE INDEX "prestamo_heredado_ejemplar_idx" ON "prestamo_heredado" USING btree ("ejemplar_id");--> statement-breakpoint
CREATE INDEX "prestamo_item_ejemplar_idx" ON "prestamo_item" USING btree ("ejemplar_id");