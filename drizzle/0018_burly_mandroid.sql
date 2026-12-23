CREATE TABLE "numero_apartado" (
	"tipo" text NOT NULL,
	"numero" integer NOT NULL,
	"motivo" text NOT NULL,
	CONSTRAINT "numero_apartado_tipo_numero_pk" PRIMARY KEY("tipo","numero"),
	CONSTRAINT "numero_apartado_tipo" CHECK ("numero_apartado"."tipo" in ('ficha', 'utm'))
);
