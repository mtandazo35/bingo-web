// Package usuarios gestiona las cuentas y el perfil propio (docs/modulos/usuarios.md). El login vive en auth.
package usuarios

import (
	"errors"
	"time"

	"bingo-web.local/api/internal/authz"
)

// Usuario es la representación pública de una cuenta: no tiene campo para la clave ni su hash.
type Usuario struct {
	ID        int64     `json:"id"`
	Nombre    string    `json:"nombre"`
	Apellido  string    `json:"apellido"`
	Correo    string    `json:"correo"`
	Telefono  string    `json:"telefono"`
	Direccion string    `json:"direccion"`
	Rol       authz.Rol `json:"rol"`
	RolNombre string    `json:"rol_nombre"`
	Activo    bool      `json:"activo"`
	CreadoEn  time.Time `json:"creado_en"`
}

// Actor es quien hace la petición; sale siempre de la sesión.
type Actor struct {
	ID       int64
	SesionID int64
	Rol      authz.Rol
	IP       string
}

// Filtros acota y ordena la lista.
type Filtros struct {
	Estado, Texto, Orden string
	Rol                  int
	Descendente          bool
	Page, PageSize       int
}

var (
	// ErrSinPermiso indica que el actor no puede gestionar usuarios.
	ErrSinPermiso = errors.New("usuarios: sin permiso")
	// ErrNoExiste indica que el usuario no existe.
	ErrNoExiste = errors.New("usuarios: no existe")
	// ErrCorreoDuplicado indica que otra cuenta, activa o no, ya usa el correo.
	ErrCorreoDuplicado = errors.New("usuarios: correo duplicado")
	// ErrUltimoAdministrador protege al último administrador activo.
	ErrUltimoAdministrador = errors.New("usuarios: es el último administrador activo")
	// ErrAutoDesactivacion impide desactivarse a uno mismo.
	ErrAutoDesactivacion = errors.New("usuarios: no puede desactivarse a sí mismo")
)

// ErrValidacion lleva los errores por campo.
type ErrValidacion struct{ Campos map[string]string }

func (e *ErrValidacion) Error() string { return "usuarios: datos inválidos" }

// ErrLimite indica que se agotaron los intentos de la ventana.
type ErrLimite struct{ Segundos int }

func (e *ErrLimite) Error() string { return "usuarios: demasiados intentos" }
