package authz

import (
	"reflect"
	"strings"
	"testing"
)

func TestAdministradorTieneTodosLosPermisos(t *testing.T) {
	for _, permiso := range Todos() {
		if !RolAdministrador.Tiene(permiso) {
			t.Errorf("Administrador no tiene %q", permiso)
		}
	}
	if !reflect.DeepEqual(RolAdministrador.Permisos(), Todos()) {
		t.Fatal("los permisos del Administrador no coinciden con Todos")
	}
}

func TestOperadorSoloGestionaEventos(t *testing.T) {
	for _, permiso := range []Permiso{PermUsuariosGestionar, PermAuditoriaVer} {
		if RolOperador.Tiene(permiso) {
			t.Errorf("Operador tiene %q", permiso)
		}
	}
	if permisos := RolOperador.Permisos(); !reflect.DeepEqual(permisos, []Permiso{PermEventosGestionar, PermEventosVer}) {
		t.Fatalf("Permisos() = %#v; se esperaban solo los de eventos", permisos)
	}
}

func TestRolesInvalidos(t *testing.T) {
	for _, rol := range []Rol{0, 3, -1, 999} {
		if rol.Valido() || rol.Nombre() != "" || rol.Tiene(PermAuditoriaVer) {
			t.Errorf("rol %d no se rechazó correctamente", rol)
		}
		if permisos := rol.Permisos(); permisos == nil || len(permisos) != 0 {
			t.Errorf("Permisos() de %d = %#v", rol, permisos)
		}
	}
}

func TestNombresYRoles(t *testing.T) {
	if RolAdministrador.Nombre() != "Administrador" || RolOperador.Nombre() != "Operador" {
		t.Fatal("nombres de rol incorrectos")
	}
	if !reflect.DeepEqual(Roles(), []Rol{1, 2}) {
		t.Fatalf("Roles() = %v", Roles())
	}
}

func TestTodosFormaOrdenYUnicidad(t *testing.T) {
	permisos := Todos()
	for i, permiso := range permisos {
		if i > 0 && permisos[i-1] >= permiso {
			t.Fatalf("permisos fuera de orden o repetidos: %v", permisos)
		}
		partes := strings.Split(string(permiso), ":")
		if len(partes) != 2 || partes[0] == "" || partes[1] == "" ||
			string(permiso) != strings.ToLower(string(permiso)) {
			t.Errorf("permiso mal formado: %q", permiso)
		}
	}
}

func TestListasSonCopias(t *testing.T) {
	todos := Todos()
	todos[0] = "cambiado:ver"
	if Todos()[0] == todos[0] {
		t.Fatal("Todos comparte memoria")
	}
	permisos := RolAdministrador.Permisos()
	permisos[0] = "cambiado:ver"
	if RolAdministrador.Permisos()[0] == permisos[0] {
		t.Fatal("Permisos comparte memoria")
	}
	roles := Roles()
	roles[0] = 99
	if Roles()[0] == roles[0] {
		t.Fatal("Roles comparte memoria")
	}
}

func TestCerrarGestionImplicaVerSiConocido(t *testing.T) {
	conocidos := map[Permiso]bool{"x:ver": true}
	conocido := func(p Permiso) bool { return conocidos[p] }
	resultado := cerrar([]Permiso{"x:gestionar", "y:gestionar"}, conocido)
	esperado := []Permiso{"x:gestionar", "x:ver", "y:gestionar"}
	if !reflect.DeepEqual(resultado, esperado) {
		t.Fatalf("cerrar() = %v; se esperaba %v", resultado, esperado)
	}
}
