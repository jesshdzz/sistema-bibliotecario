-- `biblioteca.horario` pasa de { dias, abre, cierra } a una lista de bloques.
-- `hasta` queda 30 minutos antes del cierre, para que quepa la ventana de recogida.
UPDATE "parametro" SET "valor" = jsonb_build_array(jsonb_build_object(
  'dias', "valor"->'dias',
  'desde', "valor"->'abre',
  'hasta', CASE WHEN ("valor"->>'cierra')::time - ("valor"->>'abre')::time > interval '30 minutes'
    THEN to_char(("valor"->>'cierra')::time - interval '30 minutes', 'HH24:MI')
    ELSE "valor"->>'cierra' END,
  'fin', "valor"->'cierra',
  'modalidades', '["domicilio", "sala", "fotocopia"]'::jsonb
))
WHERE "clave" = 'biblioteca.horario' AND jsonb_typeof("valor") = 'object';
