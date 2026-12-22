# Cuenta inicial del administrador y permisos del catálogo

Fecha: 2026-12-14. Tamaño: cambio chico (dos partes independientes en la misma rama).

## Intención

1. **Cuenta inicial.** Nadie puede tener el rol `administrador`: el registro siempre crea `rol = usuario` (`src/lib/auth.ts`) y RF-05 (alta del personal desde `/admin`) no existe. Está pendiente en `docs/spec/01-dominio.md`. Sin esto nadie entra a `/admin` a revisar lo migrado.
2. **Permisos del catálogo** (nota del equipo, 2026-12-14). El bibliotecario sí puede dar de alta y eliminar en el catálogo, pero no modificar; el administrador bibliotecario puede modificar, además de todo lo que hace el bibliotecario. Reemplaza en parte la decisión del 2026-11-30 («el bibliotecario solo lee y consulta»).

## Enfoques (parte 1)

| Enfoque | Qué cambia | Decisión |
|---|---|---|
| Promover una cuenta existente con un script | La persona se registra en `/registro`; un script cambia su rol | **Elegido**: la contraseña nunca pasa por nuestro código ni por la terminal; reutiliza las validaciones y el límite de intentos de better-auth |
| Crear la cuenta con contraseña desde un script | El script pide correo y contraseña | Descartado: la contraseña queda en la terminal, hay que repetir fuera de better-auth lo que hace el registro, y Node no resuelve el alias `@/` de `auth.ts` |
| `UPDATE` a mano en SQL | Nada en el repositorio | Descartado: sin validación ni bitácora |

## Parte 1: `pnpm cuenta:administrador <correo>`

- Script `scripts/cuentas/administrador.ts`, corrido como la migración (`node --env-file=.env`); requiere `DATABASE_URL`, o sea, acceso al servidor.
- Busca la cuenta por el correo en minúsculas (better-auth lo guarda así al registrarse).
  - No existe: error «regístrate primero en /registro» y código de salida 1.
  - Ya es `administrador`: lo avisa y sale con 0.
- En una transacción: cambia `rol` a `administrador` y escribe en `bitacora` (`usuario_id` nulo = sistema, `accion` `cambiar_rol`, `entidad` `user`, `entidad_id`, antes y después con el rol).
- No toca la contraseña ni el tipo de usuario (rol y tipo son distintos; el tipo se valida como el de cualquiera, RF-57). El rol se lee de la base en cada petición, así que aplica sin cerrar sesión.
- Se puede volver a correr (por ejemplo, para recuperar el acceso si el único administrador se va); no se bloquea si ya hay uno.

## Parte 2: permisos del catálogo

| Operación | `bibliotecario` | `administrador_bibliotecario` y `administrador` |
|---|---|---|
| Consultar el catálogo | sí | sí |
| Crear título (con sus ejemplares) | sí | sí |
| Agregar ejemplares | sí | sí |
| Eliminar título (mismas reglas: sin historial y no migrado) | sí | sí |
| Dar de baja ejemplares | sí | sí |
| Editar título o ejemplar | no | sí |
| Configuración, condonar sanciones | no | sí |

- Permiso nuevo `catalogo` en `src/lib/permisos.ts` para los tres roles del personal; `gestion` queda para editar, la configuración y condonar.
- Acciones de servidor (`src/app/admin/catalogo/acciones.ts`): `crearTitulo`, `eliminarTitulo`, `agregarEjemplar` y `darDeBajaEjemplar` exigen `catalogo`; `actualizarTitulo` y `actualizarEjemplar` siguen exigiendo `gestion`.
- Páginas:
  - `/admin/catalogo`: «Nuevo título» y el enlace a cada ficha con `catalogo`.
  - `/admin/catalogo/[id]`: exige `catalogo`. Sin `gestion`, el formulario de un título existente se muestra de solo lectura y sin botón de guardar; «Nuevo título» sigue editable. En la tabla de ejemplares, «Editar» solo con `gestion`; «Dar de baja» y «Agregar ejemplar» con `catalogo`.
  - `/admin/catalogo/[id]/eliminar`: exige `catalogo`.
  - `/admin/catalogo/[id]/ejemplares/[ejemplarId]`: exige `catalogo`; la tarjeta de edición solo con `gestion`, la de baja para ambos.
- La seguridad está en el servidor (cada acción llama a `exigir`); la vista de solo lectura es comodidad, no protección.
- Pruebas: `src/lib/permisos.test.ts` con el permiso nuevo.

## Documentación (primero la spec)

- `06-preguntas-abiertas.md`: fila de decisión del 2026-12-14 que reemplaza en parte la de roles del 2026-11-30.
- `02-catalogo-busqueda.md` (sección 1), `05-requerimientos.md` (RF-03) y `01-dominio.md` (permisos y cuenta inicial hecha).
- `CLAUDE.md`: la regla de roles y el comando nuevo.

## No objetivos

- RF-05 (alta, baja y restablecimiento de cuentas del personal desde `/admin`) y la validación del tipo de usuario (RF-57).
- Restablecer contraseñas (RF-56).

## Decisiones mías (corregibles)

- Solo lectura con `<fieldset disabled>` nativo sobre el formulario existente, en lugar de una vista nueva: conserva el diseño aprobado y es el cambio más chico.
- Permiso nuevo `catalogo` en vez de reutilizar `personal`: deja explícito en la lista blanca quién escribe en el catálogo.
- Verificación: el script contra una base temporal con un usuario de prueba; los permisos con pruebas unitarias, `tsc` y lint. Revisar las pantallas con una cuenta de bibliotecario queda como prueba manual.
