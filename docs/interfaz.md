# Interfaz de bingo-web

Base visual y reglas de las pantallas. Se define una vez, con el módulo de referencia, y los demás módulos la
reutilizan: ninguno inventa su propio layout, sus colores ni sus componentes.

## 1. Carácter

Aplicación empresarial: moderna, profesional, rápida, accesible y responsiva. Densidad media, sin adornos.

| Decisión | Valor |
|---|---|
| Nombre que se muestra | <…> |
| Logo | <archivo o «sin logo»> |
| Color principal | <token `primary`; valor decidido con el dueño> |
| Tipografía | <la de shadcn por defecto, salvo que el dueño pida otra> |
| Modo oscuro | Sí, con interruptor; se recuerda la elección |
| Idioma | Español |

## 2. Estructura de la aplicación

```
┌───────────────────────────────────────────────┐
│ Barra superior: nombre · tema · usuario        │
├──────────┬────────────────────────────────────┤
│ Menú     │ Título de la pantalla (h1)         │
│ lateral  │ Acciones principales               │
│ por      │ ─────────────────────────────────  │
│ grupos   │ Contenido                          │
└──────────┴────────────────────────────────────┘
```

- El menú sale de **una sola lista de módulos**; cada entrada trae ruta, etiqueta, icono y permiso.
- Un módulo que el rol no puede ver no aparece en el menú ni responde por URL.
- En pantallas pequeñas el menú se pliega en un panel deslizable.
- Un `h1` por pantalla; el título del documento sigue a la pantalla.

Grupos del menú:

| Grupo | Módulos |
|---|---|
| <…> | <…> |

## 3. Colores y tema

- **Solo tokens**: `bg-background`, `bg-card`, `text-foreground`, `text-muted-foreground`, `border`,
  `bg-primary`, `text-destructive`. Nada de `#hex`, `rgb()`, ni escalas fijas como `bg-red-500`.
- Los tokens se definen en `:root` y `.dark` y cumplen contraste AA. Los bordes de campo, 3:1.
- El estado se dice con **texto**, no solo con color.
- El contraste no se baja con opacidad.

## 4. Piezas compartidas

Viven en `web/src/components/` y se importan; no se copian a un módulo.

| Pieza | Para qué |
|---|---|
| Campos de formulario | Etiqueta, descripción y error asociados |
| Buscador de lista | Con retardo; escribe en la URL |
| Paginación | «Mostrando 1–20 de 134» |
| Orden compacto | Selector de orden en pantallas pequeñas |
| Tabla de datos (`TablaDeDatos`) | Columnas que se mueven (arrastrar el encabezado o Alt + flechas), se ensanchan (borde derecho o Alt + Mayús + flechas; doble clic, automático) y se ocultan (icono de la esquina). Se recuerda por tabla en el navegador; «Restablecer columnas» lo deshace. Con el dedo se mueve desde el asa. Acciones va siempre al final |
| Lista responsive | Tabla en escritorio, tarjetas en móvil |
| Estados de lista | Cargando, vacío, error con «Reintentar» |
| Insignia de estado | Activo, inactivo |
| Diálogo de confirmar acción | No se cierra hasta que el servidor acepta |
| Diálogo de eliminar | Explica qué usa el registro si no se puede |
| Recurso no encontrado | Misma pantalla para id inválido y 404 |

Un componente nuevo de shadcn o un cambio en una pieza compartida lo hace el orquestador.

## 5. Patrones de pantalla

| Pantalla | Patrón |
|---|---|
| Lista | Buscador y filtros arriba; tabla o tarjetas; paginación abajo; todo el estado en la URL |
| Alta y edición | Formulario en una columna; guardar abajo; errores en su campo; no se pierde lo escrito |
| Detalle | Datos agrupados en tarjetas; acciones arriba a la derecha; historial si audita |
| Tablero | Lo pendiente de la persona según su rol; cifras de dinero solo con su permiso |

## 6. Estados obligatorios

Toda pantalla que pide datos tiene los cuatro:

| Estado | Qué se ve |
|---|---|
| Carga | Esqueleto con texto para lector de pantalla |
| Vacío | Mensaje distinto con filtros y sin filtros; «Limpiar filtros» |
| Error | Mensaje del servidor y «Reintentar» |
| Éxito | Aviso breve que no mueve la página |

## 7. Avisos y confirmaciones

- Las notificaciones son un **modal** o un aviso flotante; nunca una franja arriba que recarga y hace saltar la página.
- El aviso flotante no debe tapar un botón de acción.
- Lo destructivo o que cambia estado pide confirmación.
- Un formulario con cambios sin guardar avisa antes de salir.

## 8. Responsive y accesibilidad

- Se comprueba a **390 px** y en escritorio.
- Bajo 1024 px la tabla pasa a tarjetas.
- Objetivos táctiles de 44 px.
- Todo se opera con teclado; el foco va al primer error y vuelve al origen al cerrar un diálogo.
- Etiqueta en todo control; `aria-label` en botones de solo icono; iconos decorativos ocultos al lector.
- Textos largos truncados con su `title`.

## 9. Textos

- Español claro y concreto: «Máximo 75 caracteres (llevas 80).», no «El campo no es válido.».
- Fechas y números con formato `es`. Horas en hora de Ecuador.
- Datos de ejemplo siempre inventados.
- Género correcto en las etiquetas de estado («Activa», «Inactivo»).

## 10. Flujo de una pantalla nueva

1. Especificación UX corta (Antigravity Flash, o el orquestador): estructura, estados, accesibilidad, móvil.
2. Implementación según el reparto vigente (`METODO.md`, sección 3).
3. Revisión del orquestador en navegador, a 390 px y en escritorio, en claro y en oscuro.
4. Aprobación del dueño antes de seguir con la siguiente.

## 11. Lo que no se hace

- Añadir paneles, gráficos o elementos que no se pidieron.
- Eliminar una funcionalidad existente.
- Sustituir una librería o añadir una dependencia.
- En un rediseño visual, tocar la lógica del backend, los contratos, las rutas, los permisos o las validaciones.
- Componentes gigantes o código duplicado.
