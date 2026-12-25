package authz

import (
	"slices"
	"strings"
	"testing"
)

func TestAdministradorTieneTodoYNoDependeDeLoGuardado(t *testing.T) {
	if got := Efectivos(RolAdministrador, nil); !slices.Equal(got, Todos()) {
		t.Fatalf("Administrador = %v", got)
	}
}

func TestEfectivos(t *testing.T) {
	casos := []struct{ guardados, esperado string }{
		{"", ""},
		{"eventos:jugar", "eventos:jugar eventos:ver"},
		{"eventos:gestionar eventos:eliminar", "eventos:eliminar eventos:gestionar eventos:ver"},
		{"eventos:ver", "eventos:ver"},
		{"auditoria:ver", "auditoria:ver"},
		// Aunque alguien lo escribiera en la base, gestionar usuarios no sale del Administrador.
		{"usuarios:gestionar sistema:actualizar inventado:ver eventos:ver", "eventos:ver"},
	}
	for _, c := range casos {
		got := Efectivos(3, Leer(c.guardados))
		if got == nil || Escribir(got) != c.esperado {
			t.Errorf("Efectivos(%q) = %v", c.guardados, got)
		}
	}
	if Tiene(3, Leer("eventos:jugar"), PermEventosGestionar) || !Tiene(3, Leer("eventos:jugar"), PermEventosVer) {
		t.Error("Tiene no respeta los permisos guardados")
	}
	if Tiene(0, nil, PermEventosVer) {
		t.Error("un rol sin permisos no debe tener ninguno")
	}
}

func TestTodosFormaOrdenYUnicidad(t *testing.T) {
	permisos := Todos()
	for i, permiso := range permisos {
		if i > 0 && permisos[i-1] >= permiso {
			t.Fatalf("permisos fuera de orden o repetidos: %v", permisos)
		}
		partes := strings.Split(string(permiso), ":")
		if len(partes) != 2 || partes[0] == "" || partes[1] == "" || string(permiso) != strings.ToLower(string(permiso)) {
			t.Errorf("permiso mal formado: %q", permiso)
		}
		if Asignable(permiso) == (permiso == PermUsuariosGestionar || permiso == PermSistemaActualizar) {
			t.Errorf("Asignable(%q) = %v", permiso, Asignable(permiso))
		}
	}
	permisos[0] = "cambiado:ver"
	if Todos()[0] == permisos[0] {
		t.Fatal("Todos comparte memoria")
	}
}
