package main

import (
	"context"
	"database/sql"
	"flag"
	"fmt"
	"io"
	"time"

	"bingo-web.local/api/internal/auth"
	"bingo-web.local/api/internal/config"
	"bingo-web.local/api/internal/eventos"
	"bingo-web.local/api/internal/migrate"
	"bingo-web.local/api/migrations"
)

// ejecutarAdminInicial prepara la base y crea el administrador inicial.
func ejecutarAdminInicial(args []string, salida, errores io.Writer) int {
	cfg, err := config.Load()
	if err != nil {
		fmt.Fprintln(errores, err)
		return 1
	}
	ctx, cancelar := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancelar()
	db, err := abrirBase(ctx, cfg.DBDSN, 60*time.Second)
	if err != nil {
		fmt.Fprintln(errores, err)
		return 1
	}
	defer db.Close()
	if _, err := migrate.Up(ctx, db, migrations.FS); err != nil {
		fmt.Fprintln(errores, err)
		return 1
	}
	return adminInicialConBase(ctx, db, args, salida, errores)
}

// adminInicialConBase valida argumentos y crea el administrador en una base abierta.
func adminInicialConBase(ctx context.Context, db *sql.DB, args []string, salida, errores io.Writer) int {
	flags := flag.NewFlagSet("admin-inicial", flag.ContinueOnError)
	flags.SetOutput(errores)
	correo := flags.String("correo", "", "correo del administrador")
	nombre := flags.String("nombre", "Administrador", "nombre del administrador")
	apellido := flags.String("apellido", "Inicial", "apellido del administrador")
	if err := flags.Parse(args); err != nil {
		return 2
	}
	if *correo == "" || flags.NArg() != 0 {
		fmt.Fprintln(errores, "uso: admin-inicial --correo correo")
		return 2
	}
	clave, err := auth.CrearAdministradorInicial(ctx, db, *correo, *nombre, *apellido)
	if err != nil {
		fmt.Fprintln(errores, err)
		return 1
	}
	fmt.Fprintf(salida, "Administrador creado: %s\nClave (se muestra una sola vez): %s\n",
		auth.NormalizarCorreo(*correo), clave)
	return 0
}

// ejecutarPlantillas carga los bingos de ejemplo en una instalación sin bingos.
func ejecutarPlantillas(salida, errores io.Writer) int {
	cfg, err := config.Load()
	if err != nil {
		fmt.Fprintln(errores, err)
		return 1
	}
	ctx, cancelar := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancelar()
	db, err := abrirBase(ctx, cfg.DBDSN, 60*time.Second)
	if err != nil {
		fmt.Fprintln(errores, err)
		return 1
	}
	defer db.Close()
	n, err := eventos.NewService(db).CrearPlantillas(ctx)
	if err != nil {
		fmt.Fprintln(errores, err)
		return 1
	}
	if n == 0 {
		fmt.Fprintln(salida, "Ya hay bingos: no se añadió ninguna plantilla.")
		return 0
	}
	fmt.Fprintf(salida, "Plantillas de bingo cargadas: %d\n", n)
	return 0
}
