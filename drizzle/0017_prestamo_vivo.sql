-- Un préstamo está vivo si y solo si tiene al menos un ítem vivo. Se revisa al hacer commit, para que
-- la transacción pueda cambiar préstamo e ítems en cualquier orden. La devolución parcial es válida.
CREATE FUNCTION prestamo_vivo_coherente() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  ids uuid[];
  p record;
BEGIN
  IF TG_TABLE_NAME = 'prestamo' THEN
    ids := ARRAY[NEW.id];
  ELSE
    ids := ARRAY[OLD.prestamo_id, NEW.prestamo_id];
  END IF;
  -- El bloqueo pone en fila a quienes devuelven a la vez ítems distintos del mismo préstamo:
  -- sin él, cada uno vería vivo el ítem del otro y el préstamo quedaría vivo sin ítems.
  -- Un préstamo eliminado ya no aparece aquí y no se revisa.
  FOR p IN
    SELECT id, folio, estado FROM prestamo WHERE id = ANY (ids) ORDER BY id FOR NO KEY UPDATE
  LOOP
    IF (p.estado IN ('pre_prestamo', 'activo', 'vencido'))
      <> EXISTS (SELECT 1 FROM prestamo_item i WHERE i.prestamo_id = p.id AND i.vivo)
    THEN
      RAISE EXCEPTION 'El préstamo % está en estado % y eso no coincide con sus ítems vivos', p.folio, p.estado
        USING ERRCODE = 'check_violation', CONSTRAINT = TG_NAME, TABLE = TG_TABLE_NAME;
    END IF;
  END LOOP;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER prestamo_vivo_coherente
AFTER INSERT OR UPDATE ON prestamo
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION prestamo_vivo_coherente();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER prestamo_item_vivo_coherente
AFTER INSERT OR UPDATE OR DELETE ON prestamo_item
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION prestamo_vivo_coherente();
