CREATE TABLE "titulo_isbn" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"titulo_id" uuid NOT NULL,
	"isbn" text NOT NULL,
	"nota" text
);
--> statement-breakpoint
ALTER TABLE "titulo" DROP CONSTRAINT "titulo_isbn_unique";--> statement-breakpoint
ALTER TABLE "ejemplar" ADD COLUMN "obtencion" text;--> statement-breakpoint
ALTER TABLE "titulo_isbn" ADD CONSTRAINT "titulo_isbn_titulo_id_titulo_id_fk" FOREIGN KEY ("titulo_id") REFERENCES "public"."titulo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "titulo_isbn_unico" ON "titulo_isbn" USING btree ("titulo_id","isbn");--> statement-breakpoint
CREATE INDEX "titulo_isbn_isbn_idx" ON "titulo_isbn" USING btree ("isbn");--> statement-breakpoint
ALTER TABLE "titulo" DROP COLUMN "isbn";