INSERT INTO "catalogo_valor" ("catalogo", "codigo", "etiqueta", "orden") VALUES ('carrera', 'MAE', 'Maestría', 15) ON CONFLICT ("catalogo", "codigo") DO NOTHING;
