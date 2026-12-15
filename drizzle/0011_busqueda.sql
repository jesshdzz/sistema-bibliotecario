-- Búsqueda del catálogo sin acentos ni mayúsculas y tolerante a errores de escritura (RF-49).
CREATE EXTENSION IF NOT EXISTS unaccent;
--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS pg_trgm;
--> statement-breakpoint
-- unaccent() es STABLE porque su diccionario podría cambiar; aquí no cambia, y un índice exige IMMUTABLE.
CREATE FUNCTION normalizar(texto text) RETURNS text
  LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
  RETURN lower(unaccent('unaccent'::regdictionary, texto));
--> statement-breakpoint
CREATE FUNCTION busqueda_titulo(titulo text, autor text, mencion text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE
  RETURN normalizar(titulo || ' ' || coalesce(autor, '') || ' ' || coalesce(mencion, ''));
--> statement-breakpoint
INSERT INTO "catalogo_valor" ("catalogo", "codigo", "etiqueta") VALUES
  ('idioma', 'espanol', 'Español'),
  ('idioma', 'ingles', 'Inglés')
ON CONFLICT ("catalogo", "codigo") DO NOTHING;
