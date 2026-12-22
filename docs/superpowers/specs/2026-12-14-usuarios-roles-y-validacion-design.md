# Pantalla de Usuarios: roles del personal (RF-05) y validación del tipo (RF-57)

Fecha: 2026-12-14. Rama: `usuarios` (sale de `cuenta-administrador`, que aún no está en `main`). Tamaño: proyecto chico.

## Intención y por qué

`/admin/usuarios` y `/admin/usuarios/[id]` son prototipos con listas vacías (`// shortcut: sin datos hasta conectar la base`). Hay que conectarlos a la tabla `user` para dos cosas:

1. **Roles del personal (RF-05).** El script `pnpm cuenta:administrador` solo crea administradores: los cuatro bibliotecarios (HEVL, RGG, MOJ, SM; Q35) no pueden recibir el rol `bibliotecario` y no pueden revisar la migración ni usar el catálogo.
2. **Validación del tipo (RF-57, Q25, Q38).** Toda cuenta nace `publico` con lo declarado en `tipo_solicitado`, `matricula`, `carrera`, `semestre` y `numero_trabajador`. Mientras nadie la valide, nadie es `alumno` ni `trabajador`, y circulación no podrá prestar a domicilio.

Éxito: el administrador da el rol a los bibliotecarios desde la pantalla, y el bibliotecario en ventanilla encuentra las cuentas pendientes, corrige lo declarado contra la credencial y las valida.

## Objetivos

- Lista de usuarios con búsqueda, filtro por rol y filtro «pendientes de validar».
- Detalle con los datos, la validación del tipo (con corrección) y el cambio de rol.
- Todo cambio en una transacción y en `bitacora`, autorizado en el servidor.

## No objetivos

- Restablecer contraseñas (RF-56): pendiente de revisar el plugin `admin` de better-auth (`set-user-password`).
- Importar el padrón (RF-04) y el campo `estatus`.
- Multas, sanciones y bloqueo de préstamos (RF-30 a RF-35).
- Préstamo vigente e historial con datos reales: no puede haber préstamos hasta circulación (RF-18).
- Que la persona edite su propio perfil (`/update-user` sigue deshabilitado).

## Anti-objetivos (sería un fracaso aunque funcione)

- Que alguien se asigne a sí mismo tipo o rol, o que la interfaz oculta sea la única barrera.
- Dejar el sistema sin ningún administrador.
- Perder lo que la persona declaró al corregirlo: el «antes» queda en `bitacora`.

## Restricciones

- `CLAUDE.md`: `exigir(permiso)` en cada página y cada acción de servidor; permisos en lista blanca (`src/lib/permisos.ts`); reglas críticas en la base y el resto en transacción; textos en español de México; fechas en UTC y mostradas en `America/Mexico_City`.
- Diseño: respetar el prototipo aprobado y `.claude/skills/ui-design-system/SKILL.md` (primitivas de `src/components/ui/`, tokens semánticos, `font-mono` para matrícula y número de trabajador).
- Índices únicos parciales existentes: `user_matricula_alumno_uidx` (matrícula entre alumnos) y `user_numero_trabajador_uidx` (número entre trabajadores).
- No agregar dependencias.

## Enfoques

| Enfoque | Decisión |
|---|---|
| Servicio propio `src/lib/usuarios.ts`, como `src/lib/catalogo.ts` (transacciones, bitácora, `exigir` en las acciones) | **Elegido**: sigue el patrón del proyecto y reutiliza las reglas del registro |
| Plugin `admin` de better-auth (incluido en el paquete instalado) | Descartado ahora: agrega su propia columna `role` y su modelo de permisos, que duplican `rol` y `permisos.ts`, y no conoce el tipo de usuario. Se revisa para RF-56 |

## Lo decidido con el usuario

### Quién puede qué

| Acción | `bibliotecario` y `administrador_bibliotecario` | `administrador` |
|---|---|---|
| Ver la lista y el detalle | sí (`personal`) | sí |
| Validar el tipo y corregir lo declarado | sí (`personal`) | sí |
| Cambiar el rol | no | sí (permiso nuevo `roles`, solo `administrador`) |

El bibliotecario valida **y corrige** lo declarado (decisión del 2026-12-14; confirma esa parte del valor por defecto de Q38).

### Lista `/admin/usuarios`

```
Usuarios
Cuentas registradas: tipo validado, rol y préstamo vigente.
[Nombre, correo, matrícula o nº de trabajador] [Todos los roles ▾]
[☐ Solo pendientes de validar]                          [Buscar]
3 de 120 usuarios
Nombre / correo | Matrícula / nº trab. | Tipo                  | Rol     | Préstamo vigente
Ana López       | 2021020304           | Público · pide Alumno | usuario | Ninguno
```

- Búsqueda insensible a mayúsculas en nombre, correo, matrícula y número de trabajador; filtros en la URL (`q`, `rol`, `pendientes=1`); paginación en el servidor de 50, como el catálogo.
- «Pendiente de validar»: `tipo_solicitado <> tipo_usuario`.
- Tipo y rol con su etiqueta en español; si está pendiente, «pide <tipo>».
- Se quita la columna de multas.

### Detalle `/admin/usuarios/[id]`

```
Ana López
[Datos]  Correo · Rol · Tipo · Declaró: Alumno · 2021020304 · ICO · 5.º semestre
[Tipo de usuario]  Tipo (•) Alumno ( ) Trabajador ( ) Público
                   Matrícula [..]  Carrera [ICO ▾]  Semestre [5]  (o Nº de trabajador)
                   [Validar tipo]
[Rol] (solo con `roles`)  Rol [usuario ▾]  [Cambiar rol]
Préstamo vigente · Historial (vacíos hasta circulación)
```

- **Validar tipo:** el formulario trae lo declarado; se puede elegir otro tipo (alguien registrado como externo que es alumno). Al guardar: `tipo_usuario` y `tipo_solicitado` toman el tipo elegido, y `matricula`, `carrera`, `semestre` y `numero_trabajador` toman lo corregido; lo que no corresponde al tipo queda nulo. «Público» quita la validación.
- Las reglas son las del registro (`src/lib/registro.ts`: matrícula de 10 caracteres, carrera del catálogo activo, semestre entre 1 y el máximo de la carrera, número de trabajador obligatorio), **sin** la regla del dominio del correo: en ventanilla la prueba es la credencial.
- Matrícula o número ya validados en otra cuenta: error en el campo con enlace a esa cuenta.
- Pasar a un tipo que no usa la matrícula o el número de trabajador (por ejemplo, de alumno a público) los borra a propósito; el valor anterior queda en el «antes» de `bitacora` (lo vio y aprobó el usuario).
- **Cambiar rol:** cualquiera de los cinco roles. Bloqueos: el administrador no puede quitarse su propio rol, y no puede quedar ningún administrador.
- El cambio de rol aplica en la siguiente petición, sin cerrar sesiones: `exigir` lee la sesión con `auth.api.getSession`, better-auth no tiene `cookieCache` configurado y el usuario se lee de la base en cada petición (verificado en la revisión de la rama `cuenta-administrador`).
- Se quitan la sección de multas y el botón «Bloquear préstamos» (vuelven con RF-33).

## Decisiones mías (corregibles)

- **Nadie valida su propia cuenta**, sea cual sea su rol: `validarTipo` rechaza `id === usuarioId` («Otra persona del personal debe validar tu cuenta») y el detalle muestra ese aviso en lugar del formulario. Sigue del anti-objetivo; con cuatro bibliotecarios y un administrador siempre hay otra persona.
- **Sin límite por el rol de la cuenta destino** al validar: el tipo no da acceso al sistema (eso lo da el rol, que solo cambia el administrador), así que un bibliotecario puede validar a cualquiera, incluido un administrador.
- **El rol no exige un tipo:** se puede dar un rol del personal a una cuenta `publico`. Rol y tipo son independientes (glosario); la spec describe que el personal es trabajador, pero no lo impone, y exigirlo obligaría a validar primero el número de trabajador para poder dar acceso.

- **Interfaz del servicio** (`src/lib/usuarios.ts`): `buscarUsuarios({ q, rol, pendientes, pagina })`, `obtenerUsuario(id)`, `validarTipo({ id, entrada, usuarioId })` y `cambiarRol({ id, rol, usuarioId })`, con el mismo estilo de resultado que `catalogo.ts` (`{ errores }` o éxito). Acciones en `src/app/admin/usuarios/acciones.ts`.
- **Reutilizar `datosRegistro`:** `dominios` pasa a aceptar `null` (sin regla de dominio); el registro sigue pasando los dominios.
- **Bitácora:** `accion` `validar_tipo` (antes y después de los seis campos) y `cambiar_rol` (como el script), `entidad` `user`, `usuario_id` el del personal. Si validar no cambia nada, no se escribe.
- **Concurrencia:** `SELECT … FOR UPDATE` de la cuenta y, al quitar un rol de administrador, de las cuentas administradoras antes de contarlas.
- **Regla de roles como función pura** (fácil de probar): recibe quién actúa, a quién, rol actual, rol nuevo y cuántos administradores hay, y devuelve el error o nada.
- **Etiquetas en español** de roles y tipos en `src/lib/biblioteca.ts`.
- **Préstamos:** las secciones se quedan con listas vacías y un comentario `shortcut:` hasta circulación, en lugar de consultas a una tabla que hoy no puede tener filas.
- **Orden de la lista:** por nombre.

## Pruebas esperadas

- Prueba del permiso `roles` (`permisos.test.ts`).
- Cada acción pide su permiso (como `src/app/admin/catalogo/acciones.test.ts`).
- `datosRegistro` sin dominio acepta un correo no institucional; con dominios sigue rechazándolo.
- La regla de roles: quitarse el propio rol y quitar el último administrador se rechazan; lo demás pasa.
- Verificación contra una base temporal de la validación (incluido el choque de matrícula) y del cambio de rol.

## Documentación (primero la spec)

- `06-preguntas-abiertas.md`: fila de decisión del 2026-12-14 (el bibliotecario valida y corrige lo declarado).
- `05-requerimientos.md`: RF-57 hecho; RF-05 en curso (dar y quitar roles hecho; restablecer contraseña con RF-56). `README.md`, paso 1.
- `01-dominio.md`: el permiso `roles` en la fila de permisos.

## Lo que queda al implementador

Nombres de componentes, la forma exacta de los formularios dentro del patrón `FormularioAccion` y los mensajes de error, siempre que respeten lo de arriba.
