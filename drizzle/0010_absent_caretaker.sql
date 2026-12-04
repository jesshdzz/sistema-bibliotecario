ALTER TABLE "titulo" ADD COLUMN "migrado" boolean DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE "titulo" SET "migrado" = true;
