// Package authz es el catálogo de roles y permisos de la aplicación. Es código, no datos: un rol o permiso nuevo
// se añade aquí, con su prueba.
package authz

import "sort"

// Rol es el identificador numérico de un rol (columna usuarios.rol).
type Rol int

const (
	// RolAdministrador tiene acceso total y existe siempre.
	RolAdministrador Rol = 1
	// RolOperador prepara los eventos y sus hojas; no gestiona usuarios.
	RolOperador Rol = 2
)

// Permiso tiene la forma "recurso:accion".
type Permiso string

const (
	// PermUsuariosGestionar permite gestionar usuarios y ver roles.
	PermUsuariosGestionar Permiso = "usuarios:gestionar"
	// PermEventosVer permite ver los eventos y descargar sus hojas.
	PermEventosVer Permiso = "eventos:ver"
	// PermEventosGestionar permite crear y editar eventos y generar hojas.
	PermEventosGestionar Permiso = "eventos:gestionar"
	// PermAuditoriaVer permite ver el historial de cambios y de accesos.
	PermAuditoriaVer Permiso = "auditoria:ver"
)

type info struct {
	nombre   string
	permisos []Permiso
}

var catalogo = map[Rol]info{
	RolAdministrador: {nombre: "Administrador"},
	RolOperador:      {nombre: "Operador", permisos: []Permiso{PermEventosGestionar}},
}

func init() {
	administrador := catalogo[RolAdministrador]
	administrador.permisos = Todos()
	catalogo[RolAdministrador] = administrador
}

// Valido indica si el rol está en el catálogo.
func (r Rol) Valido() bool {
	_, ok := catalogo[r]
	return ok
}

// Nombre devuelve el nombre del rol o una cadena vacía si no existe.
func (r Rol) Nombre() string {
	return catalogo[r].nombre
}

// Tiene indica si el rol incluye el permiso, incluidas sus implicaciones.
func (r Rol) Tiene(p Permiso) bool {
	if !r.Valido() {
		return false
	}
	for _, permiso := range r.Permisos() {
		if permiso == p {
			return true
		}
	}
	return false
}

// Permisos devuelve una copia ordenada de los permisos directos e implicados.
func (r Rol) Permisos() []Permiso {
	if !r.Valido() {
		return []Permiso{}
	}
	return cerrar(catalogo[r].permisos, Conocido)
}

// Roles devuelve una copia de los roles del catálogo, ordenados por id.
func Roles() []Rol {
	roles := make([]Rol, 0, len(catalogo))
	for rol := range catalogo {
		roles = append(roles, rol)
	}
	sort.Slice(roles, func(i, j int) bool { return roles[i] < roles[j] })
	return roles
}

// Todos devuelve una copia ordenada de todos los permisos conocidos.
func Todos() []Permiso {
	return []Permiso{PermAuditoriaVer, PermEventosGestionar, PermEventosVer, PermUsuariosGestionar}
}

// Conocido indica si el permiso está en el catálogo.
func Conocido(p Permiso) bool {
	for _, permiso := range Todos() {
		if permiso == p {
			return true
		}
	}
	return false
}

func cerrar(ps []Permiso, conocido func(Permiso) bool) []Permiso {
	resultado := make([]Permiso, 0, len(ps)*2)
	vistos := make(map[Permiso]bool, len(ps)*2)
	agregar := func(p Permiso) {
		if !vistos[p] {
			vistos[p] = true
			resultado = append(resultado, p)
		}
	}
	for _, p := range ps {
		agregar(p)
		const sufijo = ":gestionar"
		if len(p) > len(sufijo) && p[len(p)-len(sufijo):] == sufijo {
			ver := Permiso(string(p[:len(p)-len(sufijo)]) + ":ver")
			if conocido(ver) {
				agregar(ver)
			}
		}
	}
	sort.Slice(resultado, func(i, j int) bool { return resultado[i] < resultado[j] })
	return resultado
}
