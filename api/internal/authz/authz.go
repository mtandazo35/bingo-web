// Package authz es el catálogo de permisos de la aplicación y la regla de quién los tiene. Los permisos son código: uno
// nuevo se añade aquí, con su prueba. Los roles son datos (tabla roles), salvo el Administrador.
package authz

import (
	"slices"
	"strings"
)

// Rol es el identificador numérico de un rol (columna usuarios.rol).
type Rol int

const (
	// RolAdministrador tiene acceso total, existe siempre y no se edita.
	RolAdministrador Rol = 1
	// RolOperador viene creado; el Administrador puede cambiarlo.
	RolOperador Rol = 2
)

// Permiso tiene la forma "recurso:accion".
type Permiso string

const (
	// PermUsuariosGestionar permite gestionar usuarios y roles. Es solo del Administrador: quien lo tuviera podría
	// darse cualquier otro permiso.
	PermUsuariosGestionar Permiso = "usuarios:gestionar"
	// PermEventosVer permite ver los eventos, descargar sus hojas y comprobar una hoja.
	PermEventosVer Permiso = "eventos:ver"
	// PermEventosGestionar permite crear y editar eventos y generar hojas.
	PermEventosGestionar Permiso = "eventos:gestionar"
	// PermEventosEliminar permite eliminar eventos con sus hojas.
	PermEventosEliminar Permiso = "eventos:eliminar"
	// PermEventosJugar permite iniciar jugadas, cantar números y anotar ganadores.
	PermEventosJugar Permiso = "eventos:jugar"
	// PermSistemaActualizar permite instalar una versión nueva. Es solo del Administrador.
	PermSistemaActualizar Permiso = "sistema:actualizar"
	// PermAuditoriaVer permite ver el historial de cambios y de accesos.
	PermAuditoriaVer Permiso = "auditoria:ver"
)

// Todos devuelve una copia ordenada de todos los permisos conocidos.
func Todos() []Permiso {
	return []Permiso{PermAuditoriaVer, PermEventosEliminar, PermEventosGestionar, PermEventosJugar, PermEventosVer,
		PermSistemaActualizar, PermUsuariosGestionar}
}

// Asignable indica si el permiso se puede dar a un rol creado por el Administrador.
func Asignable(p Permiso) bool {
	return p != PermUsuariosGestionar && p != PermSistemaActualizar && slices.Contains(Todos(), p)
}

// Efectivos devuelve, ordenados, los permisos reales de un rol a partir de los guardados. El Administrador los tiene
// todos; en los demás se ignora lo que no sea asignable, aunque esté guardado, y cualquier acción implica «ver».
func Efectivos(r Rol, guardados []Permiso) []Permiso {
	if r == RolAdministrador {
		return Todos()
	}
	resultado := make([]Permiso, 0, len(guardados)+1)
	for _, p := range guardados {
		if !Asignable(p) {
			continue
		}
		recurso, _, _ := strings.Cut(string(p), ":")
		for _, q := range []Permiso{p, Permiso(recurso + ":ver")} {
			if Asignable(q) && !slices.Contains(resultado, q) {
				resultado = append(resultado, q)
			}
		}
	}
	slices.Sort(resultado)
	return resultado
}

// Tiene indica si el rol, con esos permisos guardados, incluye el permiso.
func Tiene(r Rol, guardados []Permiso, p Permiso) bool {
	return slices.Contains(Efectivos(r, guardados), p)
}

// Leer separa los permisos de una lista con espacios, que es como los devuelve la base.
func Leer(lista string) []Permiso {
	permisos := []Permiso{}
	for _, p := range strings.Fields(lista) {
		permisos = append(permisos, Permiso(p))
	}
	return permisos
}

// Escribir une los permisos con espacios, para la base.
func Escribir(ps []Permiso) string {
	partes := make([]string, len(ps))
	for i, p := range ps {
		partes[i] = string(p)
	}
	return strings.Join(partes, " ")
}
