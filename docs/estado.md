# Estado de bingo-web

## Estado actual (leer esto primero)

- **Última actualización:** 2026-12-24
- **Hecho:** fundación y login (de la plantilla) + módulo Bingos: diseño de la hoja con vista previa, figuras por tabla,
  logo, generación de hojas sin cartones repetidos, PDF, consulta de una hoja por número, duplicar y archivar.
- **Sin probar:** `despliegue/` (Compose, instalador y respaldo). La VM de desarrollo no tiene Docker.
- **Desplegado:** en ningún servidor.
- **Siguiente:** 1) probar `despliegue/` en un servidor con Docker; 2) usuarios (alta, roles, cambio de clave), auditoría
  en pantalla y actualización; 3) día del bingo: tablero para cantar números y validación de ganadores con QR.

## Desarrollo en la VM `maat` (sin Docker ni root)

`~/.local/share/bingo-dev/`: Go, Node y PostgreSQL 18 propios. `pg.sh start|stop` (base en 127.0.0.1:55432),
`test.sh ./...` (pruebas Go), `run.sh` (API en :8081 e interfaz compilada en :4173, solo locales).

## Diario

### 2026-12-24 — Módulo Bingos

- Verificado: 14 paquetes Go y la suite web en verde; recorrido real con 300 hojas (1200 cartones) y capturas en
  escritorio, tablet y teléfono; PDF revisados con 1, 4 y 6 tablas.
- Trampa: un color claro hacía ilegible el título sobre el papel blanco; ahora pasa a negro.
