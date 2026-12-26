# Trampas conocidas

Fallos ya vividos. Se repasan antes de escribir y se copian al encargo las que toquen la capa.
Cada fallo nuevo se añade aquí con su fecha.

## Base de datos y Go

1. **Una escritura puede confirmarse aunque el contexto se cancele.** Para cierres y reservas, contexto no
   cancelable con plazo; operaciones idempotentes y borrados condicionados al estado.
2. **Imports y variables sin usar no compilan.** Tampoco un nombre repetido en el paquete o en sus pruebas.
3. **Rutas con comodín que chocan con un literal de otro módulo** hacen que la aplicación entre en pánico al
   arrancar. Cada módulo, bajo su prefijo.
4. **La colación decide qué es «igual».** La unicidad se compara con la misma igualdad que usa la base.
5. **Columnas de fecha con «última modificación» automática:** una operación idempotente no debe ejecutar el `UPDATE`.
6. **Un id que no cabe en la columna** se rechaza en la ruta (404), no se trunca.
7. **El hash de la clave se calcula antes de tomar bloqueos**, nunca dentro de una transacción.
8. **Todo estado «pendiente» necesita edad máxima y purga**, o un proceso muerto bloquea para siempre.
9. **Lo de un registro hijo se acota por su id, no por el del padre.** Acotar por el padre afecta a los hermanos.
10. **Comparar un id en una respuesta:** se decodifica el JSON; buscar el texto `"1"` acierta en `"page":1`.

## Pruebas

11. **Las esperas por tiempo real son intermitentes.** Promesas diferidas, barreras y reloj inyectado.
12. **Un manejador de prueba que espera el corte del cliente sin leer el cuerpo** no se entera y la prueba se cuelga.
13. **Los avisos de Sonner se reproducen** al montar otro `Toaster`: `toast.dismiss()` antes.
14. **`matchMedia` no existe en jsdom:** hace falta un doble.
15. **El servidor de pruebas en Docker choca de puertos:** nombres únicos y sin publicar puertos.
16. **Números en español sin punto de millar por debajo de 10.000:** para probar el separador, cinco cifras.

## Docker

17. **`docker compose up -d --build` puede dejar la imagen vieja:** comparar `docker inspect` con
    `docker image inspect` y usar `up -d --force-recreate --no-deps <servicio>`.
18. **En un contenedor, el proceso 1 debe ser un init** si lanza procesos hijos.
19. **`systemctl enable --now` no reinicia lo que ya corre:** `enable` + `restart`.

19b. **`git sparse-checkout init --cone` borra las carpetas y sus archivos ignorados**, también `despliegue/.env`. Se fija
    `core.sparseCheckoutCone` y se usa `set` directamente (2026-12-26).
19c. **`docker manifest inspect` no consulta un registro sin HTTPS** salvo con `--insecure`: el de prueba lleva certificado.

## Windows y Git Bash

20. **Heredocs con barras invertidas se corrompen:** archivos con el editor.
21. **`docker run` necesita `MSYS_NO_PATHCONV=1`** y rutas con `pwd -W`.
22. **`sleep` suelto está bloqueado:** bucle con condición real.
23. **PowerShell escribe con BOM, CRLF o ASCII** (y en ASCII las tildes se vuelven `?`). No se puede reconstruir solo.
24. **`git stash` es compartido entre worktrees.**
25. **Un worktree no se borra si una terminal tiene el cwd dentro.**
26. **Lanzar agentes con worktree desde el cwd de otro repo** crea los worktrees en ese otro repo.

## Constructores

27. **Lo que no va en el encargo no existe** para el constructor.
28. **El esfuerzo más bajo puede no hacer nada** ni en una tarea pequeña.
29. **Un constructor puede entregar sin compilar o sin pruebas:** la segunda vuelta con los errores exactos suele bastar.
30. **Afirma comprobaciones que no hizo:** se exige la salida literal.
31. **Si se queda sin cuota a mitad, el trabajo puede estar hecho:** mirar `git status` antes de darlo por perdido.
32. **Codex no tiene `gofmt` en este equipo y no avisa:** el orquestador corre `gofmt -l` en el contenedor antes del
    commit (constantes sin alinear, sangría torcida).
33. **En PowerShell `>` redirige:** `awk 'length > 120'` creó un archivo vacío llamado `120`. Comprobaciones con
    `bash -c "..."` y `git status --short` antes de entregar.
34. **Un constructor puede inventar la ruta de import** (`github.com/<carpeta>/...`): la ruta es la de `api/go.mod`.
35. **«INCOMPLETO» porque no pudo compilar** no significa que el código esté mal: se compila y se prueba antes de
    pedir otra vuelta.

## PostgreSQL y la fundación

36. **PostgreSQL 18 en Docker guarda los datos en `/var/lib/postgresql/18/docker`:** el volumen (y el `tmpfs` de
    pruebas) se monta en `/var/lib/postgresql`, no en `.../data`.
37. **`pgx/stdlib` importa `pgxpool`:** `go.sum` necesita también `puddle/v2` y `x/sync` aunque el código no use el pool.
38. **Una base con conexiones abiertas no sirve de plantilla ni se renombra:** cerrar el pool antes de
    `ALTER DATABASE ... RENAME` o de `CREATE DATABASE ... TEMPLATE`; reintentar ante `55006`.
39. **`CREATE DATABASE` y `DROP DATABASE` no van dentro de una transacción.**
40. **El `lock_timeout` puesto para tomar un bloqueo se hereda** por el resto de la transacción: restaurarlo antes de
    seguir (`set_config(..., true)`).
41. **`jsonb` rechaza un JSON recortado a mitad:** si el detalle es demasiado grande se sustituye, no se corta.
42. **Docker Desktop no arranca solo:** sin él, `test-api.sh` y Compose fallan con «dockerDesktopLinuxEngine».
43. **El build de la imagen web copia `node_modules` si falta `web/.dockerignore`** y falla con «invalid file request».

## Propias de bingo-web

| Fecha | Qué pasó | Dónde | Cómo se evita |
|---|---|---|---|
| <…> | <…> | <…> | <…> |
