INSERT INTO "categoria" ("nombre", "permite_domicilio", "permite_fotocopia", "orden") VALUES
  ('Consulta', false, true, 1),
  ('Tesis', true, true, 2),
  ('Posgrado', true, true, 3),
  ('INEGI', true, true, 4),
  ('Libros y revistas', true, true, 5)
ON CONFLICT ("nombre") DO NOTHING;
--> statement-breakpoint
INSERT INTO "catalogo_valor" ("catalogo", "codigo", "etiqueta", "orden") VALUES
  ('obtencion', 'compra', 'Compra', 1),
  ('obtencion', 'donacion', 'Donación', 2),
  ('obtencion', 'reposicion', 'Reposición', 3)
ON CONFLICT ("catalogo", "codigo") DO NOTHING;
