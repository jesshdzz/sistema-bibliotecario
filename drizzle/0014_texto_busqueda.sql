-- Texto de búsqueda de cada título: lo que encuentra la caja general (RF-49).
CREATE FUNCTION refrescar_busqueda(id_titulo uuid) RETURNS void LANGUAGE sql AS $$
  INSERT INTO titulo_busqueda (titulo_id, texto)
  SELECT t.id, normalizar(concat_ws(' ', t.titulo, t.autor_principal, t.mencion_responsabilidad,
    t.coautor, t.traductor, t.editor, t.compilador, t.coordinador, t.asesor, t.ilustrador,
    t.prologo, t.prefacio, t.introduccion,
    (SELECT string_agg(m.materia, ' ') FROM titulo_materia m WHERE m.titulo_id = t.id),
    t.contenido))
  FROM titulo t WHERE t.id = id_titulo
  ON CONFLICT (titulo_id) DO UPDATE SET texto = excluded.texto;
$$;
--> statement-breakpoint
CREATE FUNCTION titulo_refrescar_busqueda() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM refrescar_busqueda(NEW.id);
  RETURN NULL;
END;
$$;
--> statement-breakpoint
-- Al eliminar un título, la cascada borra sus materias y llega aquí sin título: no inserta nada.
CREATE FUNCTION titulo_materia_refrescar_busqueda() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM refrescar_busqueda(COALESCE(NEW.titulo_id, OLD.titulo_id));
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER titulo_refrescar_busqueda
AFTER INSERT OR UPDATE ON titulo
FOR EACH ROW EXECUTE FUNCTION titulo_refrescar_busqueda();
--> statement-breakpoint
CREATE TRIGGER titulo_materia_refrescar_busqueda
AFTER INSERT OR UPDATE OR DELETE ON titulo_materia
FOR EACH ROW EXECUTE FUNCTION titulo_materia_refrescar_busqueda();
--> statement-breakpoint
SELECT refrescar_busqueda(id) FROM titulo;
