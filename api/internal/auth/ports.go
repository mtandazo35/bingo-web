package auth

import (
	"context"
	"errors"
	"net/http"
)

// ErrNoAutenticado lo devuelve Autenticar cuando la petición no trae una sesión válida (sin cookie, caducada,
// revocada o de un usuario inactivo).
var ErrNoAutenticado = errors.New("no autenticado")

// Authenticator averigua quién hace una petición. Lo implementa el módulo de Usuarios con las sesiones de la base;
// las pruebas de otros paquetes usan uno falso.
//
// Devuelve ErrNoAutenticado si no hay sesión válida; cualquier otro error es un fallo interno (el middleware
// responde 500).
type Authenticator interface {
	Autenticar(r *http.Request) (*Principal, error)
}

// Motivo dice por qué el sistema cerró una sesión (columna accesos.motivo).
type Motivo string

const (
	// MotivoCuentaDesactivada: un administrador desactivó la cuenta.
	MotivoCuentaDesactivada Motivo = "cuenta_desactivada"
	// MotivoClaveFijada: un administrador puso una clave nueva.
	MotivoClaveFijada Motivo = "clave_fijada"
	// MotivoClaveCambiada: la persona cambió su clave y se cerraron sus otras sesiones.
	MotivoClaveCambiada Motivo = "clave_cambiada"
	// MotivoNuevoIngreso: volvió a entrar en el mismo navegador con otra sesión abierta.
	MotivoNuevoIngreso Motivo = "nuevo_ingreso"
)

// SessionRevoker revoca sesiones. Lo implementa el módulo de Usuarios (al desactivar a alguien, cambiarle la clave
// o el rol).
type SessionRevoker interface {
	// RevocarSesionesDeUsuario revoca todas las sesiones activas del usuario, salvo exceptoSesionID (0 = ninguna), y
	// anota cada una en accesos con su motivo.
	RevocarSesionesDeUsuario(ctx context.Context, usuarioID, exceptoSesionID int64, motivo Motivo) error
}

// SinSesiones es el Authenticator de la fundación, antes de que exista el login: toda petición queda sin sesión
// (401 en las rutas protegidas). El módulo de Usuarios lo sustituye por el real.
type SinSesiones struct{}

// Autenticar devuelve siempre ErrNoAutenticado.
func (SinSesiones) Autenticar(*http.Request) (*Principal, error) { return nil, ErrNoAutenticado }
