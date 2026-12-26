// Punto de entrada de la API.
package main

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"bingo-web.local/api/internal/actualizacion"
	"bingo-web.local/api/internal/app"
	"bingo-web.local/api/internal/auth"
	"bingo-web.local/api/internal/config"
	"bingo-web.local/api/internal/migrate"
	"bingo-web.local/api/internal/usuarios"
	"bingo-web.local/api/internal/version"
	"bingo-web.local/api/migrations"
	_ "github.com/jackc/pgx/v5/stdlib"
)

// plazoDeCierre es cuánto se espera a que terminen las peticiones en curso al apagar.
const plazoDeCierre = 10 * time.Second

// intervaloPurga es cada cuánto se borran las sesiones y los intentos de login vencidos.
const intervaloPurga = time.Hour

// intervaloActualizaciones es cada cuánto se mira si el servidor terminó una actualización.
const intervaloActualizaciones = 30 * time.Second

func main() {
	if len(os.Args) > 1 && os.Args[1] == "admin-inicial" {
		os.Exit(ejecutarAdminInicial(os.Args[2:], os.Stdout, os.Stderr))
	}
	if len(os.Args) > 1 && os.Args[1] == "plantillas" {
		os.Exit(ejecutarPlantillas(os.Stdout, os.Stderr))
	}
	// La usa el actualizador para saber qué versión corre de verdad.
	if len(os.Args) > 1 && os.Args[1] == "version" {
		fmt.Println(version.Version)
		return
	}
	if err := ejecutar(); err != nil {
		slog.New(slog.NewJSONHandler(os.Stdout, nil)).Error("la API se detuvo", "error", err.Error())
		os.Exit(1)
	}
}

// ejecutar carga la configuración, prepara la base y sirve hasta recibir una señal.
func ejecutar() error {
	log := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	cfg, err := config.Load()
	if err != nil {
		return err
	}
	ctx, parar := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer parar()
	db, err := abrirBase(ctx, cfg.DBDSN, 60*time.Second)
	if err != nil {
		return err
	}
	defer db.Close()
	aplicadas, err := migrate.Up(ctx, db, migrations.FS)
	if err != nil {
		return fmt.Errorf("migraciones: %w", err)
	}
	// Sesiones y login reales (auth.Service autentica cada petición) y su purga periódica.
	sesiones := auth.NewService(db, cfg).ConLogger(log)
	sesiones.IniciarPurga(ctx, intervaloPurga)
	rutasLogin := auth.NewHandler(sesiones, cfg).ConLogger(log)
	// Usuarios se conecta aquí y no en app.modulos porque cierra sesiones con el mismo servicio del login.
	rutasUsuarios := usuarios.NewHandler(usuarios.NewService(db, sesiones), cfg, log)
	actualizaciones := actualizacion.NewService(db, cfg.ActualizacionDir, log)
	actualizaciones.Iniciar(ctx, intervaloActualizaciones)
	rutasSistema := actualizacion.NewHandler(actualizaciones, cfg, log)
	servidor := &http.Server{
		Addr:              cfg.HTTPAddr,
		Handler:           app.Nueva(db, cfg, log, sesiones, rutasLogin, rutasUsuarios, rutasSistema).Handler,
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       120 * time.Second,
	}
	fallo := make(chan error, 1)
	go func() {
		log.Info("servidor escuchando", "direccion", cfg.HTTPAddr, "migraciones", aplicadas)
		fallo <- servidor.ListenAndServe()
	}()
	select {
	case err := <-fallo:
		if !errors.Is(err, http.ErrServerClosed) {
			return err
		}
	case <-ctx.Done():
		cierre, cancelar := context.WithTimeout(context.Background(), plazoDeCierre)
		defer cancelar()
		if err := servidor.Shutdown(cierre); err != nil {
			return fmt.Errorf("cierre del servidor: %w", err)
		}
		log.Info("servidor detenido")
	}
	return nil
}

// abrirBase abre el pool y espera a que la base responda o se agote el plazo.
func abrirBase(ctx context.Context, dsn string, espera time.Duration) (*sql.DB, error) {
	db, err := sql.Open("pgx", dsn)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(20)
	db.SetMaxIdleConns(5)
	db.SetConnMaxLifetime(30 * time.Minute)
	plazo, cancelar := context.WithTimeout(ctx, espera)
	defer cancelar()
	for {
		err = db.PingContext(plazo)
		if err == nil {
			return db, nil
		}
		temporizador := time.NewTimer(time.Second)
		select {
		case <-plazo.Done():
			temporizador.Stop()
			db.Close()
			return nil, fmt.Errorf("la base de datos no respondió en %s: %w", espera, err)
		case <-temporizador.C:
		}
	}
}
