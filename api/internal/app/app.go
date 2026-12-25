// Package app ensambla la aplicación: middlewares, rutas comunes y módulos.
// Es el único sitio donde se conecta un módulo nuevo, con una línea en modulos.
package app

import (
	"context"
	"database/sql"
	"log/slog"
	"net/http"
	"time"

	"bingo-web.local/api/internal/auth"
	"bingo-web.local/api/internal/config"
	"bingo-web.local/api/internal/eventos"
	"bingo-web.local/api/internal/httpx"
	"bingo-web.local/api/internal/juego"
	"bingo-web.local/api/internal/registros"
)

// Modulo es lo que cada módulo de negocio expone para montarse.
type Modulo interface {
	Register(mux *http.ServeMux, mw auth.Middlewares)
}

// Aplicacion es la aplicación ensamblada.
type Aplicacion struct {
	// Handler atiende todas las rutas.
	Handler http.Handler
}

// Nueva ensambla la aplicación con su autenticador y módulos adicionales.
func Nueva(db *sql.DB, cfg config.Config, log *slog.Logger, aut auth.Authenticator, extras ...Modulo) *Aplicacion {
	if log == nil {
		log = slog.Default()
	}
	mw := auth.NewMiddlewares(aut, log)
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) {
		ctx, cancelar := context.WithTimeout(r.Context(), 2*time.Second)
		defer cancelar()
		if err := db.PingContext(ctx); err != nil {
			log.Error("la base de datos no responde", "error", err)
			httpx.Error(w, http.StatusServiceUnavailable, "base_no_disponible", "La base de datos no responde.")
			return
		}
		httpx.JSON(w, http.StatusOK, map[string]string{"estado": "ok"})
	})
	for _, modulo := range modulos(db, cfg, log) {
		modulo.Register(mux, mw)
	}
	for _, modulo := range extras {
		modulo.Register(mux, mw)
	}
	mux.HandleFunc("/api/", func(w http.ResponseWriter, _ *http.Request) {
		httpx.NoEncontrado(w)
	})
	return &Aplicacion{Handler: httpx.Chain(
		mux, httpx.RequestID(), httpx.Recover(log), httpx.Log(log, cfg.TrustedProxies),
		httpx.CabecerasSeguridad(), httpx.RequerirCSRF(), httpx.ErroresJSON(),
	)}
}

func modulos(db *sql.DB, cfg config.Config, log *slog.Logger) []Modulo {
	// Una línea por módulo.
	return []Modulo{
		eventos.NewHandler(eventos.NewService(db), cfg, log),
		juego.NewHandler(juego.NewService(db), cfg, log),
		registros.NewHandler(registros.NewService(db), log),
	}
}
