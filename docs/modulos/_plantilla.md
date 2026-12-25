# Módulo: <Nombre>

Especificación de un módulo. Se copia como `docs/modulos/<modulo>.md` y se rellena antes de encargar nada.

| | |
|---|---|
| Nombre en código | `<modulo>` |
| Ruta base del front | `/<modulo>` |
| Rango de migraciones | `NN00`–`NN99` |
| Nivel de riesgo | bajo · medio · alto (dinero, permisos, equipos de red) |
| Depende de | <módulos que deben existir antes> |

## 1. Para qué sirve

<Dos o tres frases: qué resuelve y quién lo usa.>

## 2. Permisos

| Permiso | Roles | Qué permite |
|---|---|---|
| `<modulo>:ver` | <…> | <…> |
| `<modulo>:gestionar` | <…> | <…> |

## 3. Datos

| Campo | Tipo | Obligatorio | Reglas | Nota |
|---|---|---|---|---|
| <…> | <…> | <…> | <…> | <…> |

Tablas que lee: <…> · Tablas que escribe: <…> · Unicidad exigida: <…>

## 4. Rutas

| Método y ruta | Permiso | Respuesta | Errores propios |
|---|---|---|---|
| `GET /api/<modulo>` | `:ver` | 200 página | — |
| `POST /api/<modulo>` | `:gestionar` | 201 + `Location` | <…> |
| `GET /api/<modulo>/{id}` | `:ver` | 200 | — |
| `PUT /api/<modulo>/{id}` | `:gestionar` | 200 | <…> |
| `POST /api/<modulo>/{id}/desactivar` | `:gestionar` | 200 | — |
| `POST /api/<modulo>/{id}/restaurar` | `:gestionar` | 200 | — |
| `DELETE /api/<modulo>/{id}` | `:gestionar` | 204 | `<modulo>_activo`, `<modulo>_en_uso` |

## 5. Reglas de negocio

1. <…>

## 6. Pantallas

| Pantalla | Ruta | Qué muestra | Acciones |
|---|---|---|---|
| Lista | `/<modulo>` | <columnas, filtros, orden> | <…> |
| Alta | `/<modulo>/nuevo` | <campos> | Guardar |
| Detalle | `/<modulo>/:id` | <…> | Editar, desactivar, eliminar |

## 7. Auditoría

Acciones que se auditan: <…>

## 8. Pruebas propias del módulo

Además de las obligatorias de `docs/guia-modulo.md`:

1. <caso que solo existe en este módulo>

## 9. Preguntas para el dueño

| N.º | Pregunta | Recomendación | Respuesta |
|---|---|---|---|
| 1 | <…> | <…> | <…> |

## 10. Fuera de alcance

<Lo que este módulo no hace.>
