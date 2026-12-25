# bingo-web

<Una frase: quÃ© es el sistema y para quiÃ©n.>

Creado el 2026-12-24 a partir de `plantilla-sistema`: trae la fundaciÃ³n hecha (API en Go sobre PostgreSQL, interfaz
React + Tailwind + shadcn/ui, Compose y scripts de prueba). El login y los mÃ³dulos de negocio se construyen aquÃ­.

## Arrancar en local

```bash
docker compose -f docker/compose.yml up -d --build   # interfaz :8080, API :8081
bash scripts/test-api.sh                             # pruebas del backend (Docker)
```

## Por dÃ³nde empezar

1. `docs/cuestionario.md` â€” contestarlo con el dueÃ±o.
2. `docs/decisiones.md` â€” pasar ahÃ­ las respuestas.
3. `PILA.md` â€” confirmar versiones contra la documentaciÃ³n oficial.
4. `docs/contrato.md` â€” secciones 1 a 7, antes de escribir cÃ³digo.
5. `METODO.md` â€” fases y flujo con el orquestador.

## Documentos

| Archivo | Para quÃ© |
|---|---|
| `PILA.md` | Lenguajes, librerÃ­as y herramientas |
| `METODO.md` | CÃ³mo se trabaja |
| `CLAUDE.md` Â· `AGENTS.md` | Reglas del orquestador y de los constructores |
| `docs/contrato.md` | Fuente de verdad de la API y la base |
| `docs/modulos/usuarios.md` Â· `docs/modulos/actualizacion.md` | Apartados fijos: usuarios y actualizaciÃ³n |
| `docs/seguridad.md` Â· `docs/registros.md` | Apartados fijos: seguridad y registros |
| `docs/guia-modulo.md` Â· `docs/modulos/` | CÃ³mo se construye un mÃ³dulo y su especificaciÃ³n |
| `docs/plan.md` Â· `docs/encargo.md` | Plan de orquestaciÃ³n y encargo a un constructor |
| `docs/qa.md` | Control de calidad |
| `docs/interfaz.md` | Base visual |
| `docs/despliegue.md` | CÃ³mo se lleva a un servidor |
| `docs/estado.md` Â· `docs/trampas.md` | Diario y fallos ya vividos |
| `docs/mapa.md` Â· `docs/mapa/` | DÃ³nde estÃ¡ cada cosa en el cÃ³digo (lo carga `CLAUDE.md`) |
