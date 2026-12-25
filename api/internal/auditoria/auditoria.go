// Package auditoria registra cambios de todos los módulos, cada uno con su objetivo_tipo.
// Los eventos se escriben en la transacción del cambio y por eso solo acepta *sql.Tx.
// actor_id procede de la sesión y la IP de proxies de confianza ya validados por quien llama.
// Nunca registra secretos: una defensa automática rechaza nombres de campos sensibles.
package auditoria

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"strings"
	"unicode/utf8"
)

// Límites de las columnas de la tabla auditoria (migración 0002).
const (
	// MaxDetalle son los bytes máximos del JSON del detalle; si se pasa se guarda {"recortado":true,"bytes":n}.
	MaxDetalle = 8000
	// MaxIP es el largo de la columna ip (cabe una IPv6 completa); se recorta.
	MaxIP = 45
	// MaxAccion y MaxObjetivoTipo son los largos de varchar(60) y varchar(30).
	MaxAccion       = 60
	MaxObjetivoTipo = 30
)

// ErrEventoInvalido indica que un evento no se puede registrar con seguridad.
var ErrEventoInvalido = errors.New("auditoria: evento inválido")

const sqlInsertarAuditoria = `INSERT INTO auditoria
	(actor_id, accion, objetivo_tipo, objetivo_id, detalle, ip)
	VALUES ($1, $2, $3, $4, $5, $6)`

// Evento contiene los datos confiables de un cambio de negocio.
type Evento struct {
	ActorID      int64
	Accion       string
	ObjetivoTipo string
	ObjetivoID   int64
	Detalle      any
	IP           string
}

// Cambio describe los valores anterior y posterior de un campo modificado.
type Cambio struct {
	Antes   any `json:"antes"`
	Despues any `json:"despues"`
}

// Registrar escribe el evento dentro de la transacción del cambio.
func Registrar(ctx context.Context, tx *sql.Tx, e Evento) error {
	if !etiquetaValida(e.Accion, MaxAccion) ||
		!etiquetaValida(e.ObjetivoTipo, MaxObjetivoTipo) || e.ObjetivoID < 0 {
		return ErrEventoInvalido
	}
	var detalle any
	if e.Detalle != nil {
		b, err := json.Marshal(e.Detalle)
		if err != nil {
			return err
		}
		var contenido any
		if err := json.Unmarshal(b, &contenido); err != nil {
			return err
		}
		if contieneSecreto(contenido) {
			return ErrEventoInvalido
		}
		if len(b) > MaxDetalle {
			b, err = json.Marshal(struct {
				Recortado bool `json:"recortado"`
				Bytes     int  `json:"bytes"`
			}{true, len(b)})
			if err != nil {
				return err
			}
		}
		detalle = string(b)
	}
	var actor any
	if e.ActorID > 0 {
		actor = e.ActorID
	}
	var objetivo any
	if e.ObjetivoID > 0 {
		objetivo = e.ObjetivoID
	}
	_, err := tx.ExecContext(ctx, sqlInsertarAuditoria, actor, e.Accion,
		e.ObjetivoTipo, objetivo, detalle, recortar(e.IP, MaxIP))
	return err
}

func etiquetaValida(s string, maximo int) bool {
	if s == "" || utf8.RuneCountInString(s) > maximo {
		return false
	}
	for _, r := range s {
		if (r < 'a' || r > 'z') && (r < '0' || r > '9') && r != '_' {
			return false
		}
	}
	return true
}

func contieneSecreto(v any) bool {
	switch dato := v.(type) {
	case map[string]any:
		for clave, valor := range dato {
			if claveSensible(clave) || contieneSecreto(valor) {
				return true
			}
		}
	case []any:
		for _, valor := range dato {
			if contieneSecreto(valor) {
				return true
			}
		}
	}
	return false
}

func claveSensible(clave string) bool {
	clave = strings.ToLower(clave)
	for _, parte := range []string{
		"clave", "password", "contrasena", "contraseña", "token", "hash", "secreto", "secret",
	} {
		if strings.Contains(clave, parte) {
			return true
		}
	}
	return false
}

// recortar limita una cadena a n caracteres Unicode.
func recortar(s string, n int) string {
	if utf8.RuneCountInString(s) <= n {
		return s
	}
	r := []rune(s)
	return string(r[:n])
}
