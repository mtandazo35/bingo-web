// Package registros enseña al Administrador la auditoría general y los accesos (docs/registros.md). Solo lee.
package registros

import (
	"encoding/json"
	"errors"
	"time"

	"bingo-web.local/api/internal/auth"
	"bingo-web.local/api/internal/authz"
)

// ErrSinPermiso indica que quien pregunta no puede ver los registros.
var ErrSinPermiso = errors.New("registros: sin permiso")

// Cambio es un evento de auditoría de cualquier módulo.
type Cambio struct {
	ID      int64  `json:"id"`
	ActorID *int64 `json:"actor_id"`
	// ActorNombre es el nombre actual; vacío si lo hizo el sistema o la cuenta ya no existe.
	ActorNombre  string `json:"actor_nombre"`
	Accion       string `json:"accion"`
	ObjetivoTipo string `json:"objetivo_tipo"`
	ObjetivoID   *int64 `json:"objetivo_id"`
	// ObjetivoNombre es el nombre actual o, si se eliminó, el que guardó el detalle.
	ObjetivoNombre string          `json:"objetivo_nombre"`
	ObjetivoExiste bool            `json:"objetivo_existe"`
	Detalle        json.RawMessage `json:"detalle"`
	IP             string          `json:"ip"`
	CreadoEn       time.Time       `json:"creado_en"`
}

// Acceso es un intento de entrada o el fin de una sesión.
type Acceso struct {
	ID        int64     `json:"id"`
	Correo    string    `json:"correo"`
	UsuarioID *int64    `json:"usuario_id"`
	Nombre    string    `json:"nombre"`
	Resultado string    `json:"resultado"`
	Motivo    string    `json:"motivo"`
	IP        string    `json:"ip"`
	UserAgent string    `json:"user_agent"`
	CreadoEn  time.Time `json:"creado_en"`
}

// Filtros acota cualquiera de las dos listas. Desde se incluye y Hasta no; nil es sin límite.
type Filtros struct {
	Texto                   string
	Accion, Tipo, Resultado string
	Desde, Hasta            *time.Time
	Page, PageSize          int
}

func exigir(quien auth.Principal) error {
	if !quien.Tiene(authz.PermAuditoriaVer) {
		return ErrSinPermiso
	}
	return nil
}
