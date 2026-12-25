// Package auth: autenticación y sesión.
//
// Este archivo, ports.go y middleware.go son las COSTURAS del contrato (docs/contrato.md sección 7) y están
// CONGELADOS: los usan todos los módulos para proteger sus rutas. El login, las sesiones y los límites de intentos
// (service.go, handler.go…) llegan con el módulo de Usuarios.
package auth

import (
	"context"

	"bingo-web.local/api/internal/authz"
)

// Principal es el usuario autenticado de una petición.
type Principal struct {
	UsuarioID int64
	Correo    string
	Nombre    string
	Apellido  string
	// Rol es el rol ACTUAL en la base (no una copia de cuando se creó la sesión).
	Rol       authz.Rol
	RolNombre string
	// Permisos son los guardados en el rol; lo que valen lo decide Tiene.
	Permisos []authz.Permiso
	SesionID int64
}

// Me es la representación pública del usuario autenticado (GET /api/auth/me, docs/modulos/usuarios.md sección 4).
type Me struct {
	ID        int64    `json:"id"`
	Nombre    string   `json:"nombre"`
	Apellido  string   `json:"apellido"`
	Correo    string   `json:"correo"`
	Rol       int      `json:"rol"`
	RolNombre string   `json:"rol_nombre"`
	Permisos  []string `json:"permisos"`
}

// Me convierte el principal en su representación pública. Permisos es siempre un arreglo (nunca null).
func (p Principal) Me() Me {
	permisos := []string{}
	for _, perm := range authz.Efectivos(p.Rol, p.Permisos) {
		permisos = append(permisos, string(perm))
	}
	return Me{
		ID:        p.UsuarioID,
		Nombre:    p.Nombre,
		Apellido:  p.Apellido,
		Correo:    p.Correo,
		Rol:       int(p.Rol),
		RolNombre: p.RolNombre,
		Permisos:  permisos,
	}
}

// Tiene indica si el usuario tiene el permiso.
func (p Principal) Tiene(perm authz.Permiso) bool { return authz.Tiene(p.Rol, p.Permisos, perm) }

type ctxKeyPrincipal struct{}

// ContextoConPrincipal devuelve un contexto que lleva al usuario autenticado. Lo usa el middleware RequireAuth y
// también las pruebas de otros paquetes.
func ContextoConPrincipal(ctx context.Context, p *Principal) context.Context {
	return context.WithValue(ctx, ctxKeyPrincipal{}, p)
}

// PrincipalDe devuelve el usuario autenticado de la petición, si lo hay.
func PrincipalDe(ctx context.Context) (*Principal, bool) {
	p, ok := ctx.Value(ctxKeyPrincipal{}).(*Principal)
	return p, ok && p != nil
}
