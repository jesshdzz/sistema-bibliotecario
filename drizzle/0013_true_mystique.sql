CREATE TABLE "titulo_busqueda" (
	"titulo_id" uuid PRIMARY KEY NOT NULL,
	"texto" text NOT NULL
);
--> statement-breakpoint
DROP INDEX "titulo_busqueda_trgm_idx";--> statement-breakpoint
DROP INDEX "titulo_busqueda_fts_idx";--> statement-breakpoint
ALTER TABLE "titulo" ADD COLUMN "coautor" text;--> statement-breakpoint
ALTER TABLE "titulo" ADD COLUMN "traductor" text;--> statement-breakpoint
ALTER TABLE "titulo" ADD COLUMN "editor" text;--> statement-breakpoint
ALTER TABLE "titulo" ADD COLUMN "compilador" text;--> statement-breakpoint
ALTER TABLE "titulo" ADD COLUMN "coordinador" text;--> statement-breakpoint
ALTER TABLE "titulo" ADD COLUMN "asesor" text;--> statement-breakpoint
ALTER TABLE "titulo" ADD COLUMN "ilustrador" text;--> statement-breakpoint
ALTER TABLE "titulo" ADD COLUMN "prologo" text;--> statement-breakpoint
ALTER TABLE "titulo" ADD COLUMN "prefacio" text;--> statement-breakpoint
ALTER TABLE "titulo" ADD COLUMN "introduccion" text;--> statement-breakpoint
ALTER TABLE "titulo_busqueda" ADD CONSTRAINT "titulo_busqueda_titulo_id_titulo_id_fk" FOREIGN KEY ("titulo_id") REFERENCES "public"."titulo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "titulo_busqueda_texto_trgm_idx" ON "titulo_busqueda" USING gin ("texto" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "titulo_busqueda_texto_fts_idx" ON "titulo_busqueda" USING gin (to_tsvector('spanish', "texto"));