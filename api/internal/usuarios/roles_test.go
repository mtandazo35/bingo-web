package usuarios

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"
	"sync"
	"testing"

	"bingo-web.local/api/internal/authz"
)

func (b *banco) crearRol(admin, nombre string, permisos ...string) Rol {
	b.t.Helper()
	w := b.pedir("POST", "/api/roles", admin, map[string]any{"nombre": nombre, "permisos": permisos})
	b.espera(w, 201, "")
	var r Rol
	if err := json.Unmarshal(w.Body.Bytes(), &r); err != nil {
		b.t.Fatal(err)
	}
	return r
}

func rutaRol(id authz.Rol) string { return fmt.Sprintf("/api/roles/%d", id) }

func TestCicloDeUnRol(t *testing.T) {
	b := nuevoBanco(t)
	_, admin := b.persona(authz.RolAdministrador)
	r := b.crearRol(admin, "  Cantador  ", "eventos:jugar")
	if r.ID < 3 || r.Nombre != "Cantador" || r.Fijo || r.Usuarios != 0 ||
		!slices.Equal(r.Permisos, []authz.Permiso{"eventos:jugar", "eventos:ver"}) {
		t.Fatalf("rol = %+v", r)
	}
	// Los nombres no se repiten, tampoco cambiando mayúsculas ni el del Administrador.
	for _, nombre := range []string{"CANTADOR", "administrador"} {
		b.espera(b.pedir("POST", "/api/roles", admin, map[string]any{"nombre": nombre, "permisos": []string{"eventos:ver"}}), 409, "rol_duplicado")
	}
	u, token := b.persona(r.ID)
	b.espera(b.pedir("DELETE", rutaRol(r.ID), admin, nil), 409, "rol_en_uso")

	// Editar vale en la siguiente petición y se audita una sola vez aunque se repita.
	for range 2 {
		b.espera(b.pedir("PUT", rutaRol(r.ID), admin, map[string]any{"nombre": "Auditor", "permisos": []string{"auditoria:ver"}}), 200, "")
	}
	if n := b.eventos("rol_editado"); n != 1 {
		t.Fatalf("rol_editado = %d", n)
	}
	if w := b.pedir("GET", "/api/perfil", token, nil); !strings.Contains(w.Body.String(), `"rol_nombre":"Auditor"`) {
		t.Fatalf("perfil = %s", w.Body)
	}
	b.espera(b.pedir("PUT", ruta(u.ID, ""), admin, map[string]any{"nombre": "Eva", "apellido": "Mora", "correo": u.Correo,
		"telefono": "", "direccion": "", "rol": 2}), 200, "")
	if n := b.contar(`SELECT count(*) FROM auditoria WHERE accion = 'usuario_rol_cambiado'
		AND detalle->'cambios'->'rol' = '{"antes":"Auditor","despues":"Operador"}'`); n != 1 {
		t.Fatal("el cambio de rol debe guardar los nombres")
	}
	b.espera(b.pedir("DELETE", rutaRol(r.ID), admin, nil), 204, "")
	b.espera(b.pedir("DELETE", rutaRol(r.ID), admin, nil), 404, "no_encontrado")
	if b.eventos("rol_creado") != 1 || b.eventos("rol_eliminado") != 1 {
		t.Fatal("crear y eliminar deben auditarse")
	}
	// Asignar un rol que no existe es un error del campo, no un 500.
	for _, id := range []int{int(r.ID), 0, 99999} {
		datos := alta()
		datos["rol"] = id
		if campos := b.espera(b.pedir("POST", "/api/usuarios", admin, datos), 422, "validacion"); campos["rol"] == "" {
			t.Fatalf("rol %d: %v", id, campos)
		}
	}
}

func TestRolNoDaPoderSobreLosUsuarios(t *testing.T) {
	b := nuevoBanco(t)
	_, admin := b.persona(authz.RolAdministrador)
	// Nadie puede crear un segundo administrador por la vía de los permisos.
	for _, permisos := range [][]string{{"usuarios:gestionar"}, {"eventos:ver", "usuarios:gestionar"}, {"inventado:ver"}, {}} {
		w := b.pedir("POST", "/api/roles", admin, map[string]any{"nombre": "X", "permisos": permisos})
		if campos := b.espera(w, 422, "validacion"); campos["permisos"] == "" {
			t.Fatalf("%v: %v", permisos, campos)
		}
	}
	b.espera(b.pedir("PUT", "/api/roles/1", admin, map[string]any{"nombre": "Jefe", "permisos": []string{"eventos:ver"}}), 409, "rol_fijo")
	b.espera(b.pedir("DELETE", "/api/roles/1", admin, nil), 409, "rol_fijo")
	b.espera(b.pedir("PUT", "/api/roles/99999", admin, map[string]any{"nombre": "Y", "permisos": []string{"eventos:ver"}}), 404, "no_encontrado")

	r := b.crearRol(admin, "Todo", "eventos:gestionar", "eventos:eliminar", "eventos:jugar", "auditoria:ver")
	// Ni aunque alguien lo escriba en la base.
	if _, err := b.db.Exec(`UPDATE roles SET permisos = '{usuarios:gestionar}' WHERE id = $1`, int(r.ID)); err != nil {
		t.Fatal(err)
	}
	u, token := b.persona(r.ID)
	cuerpo := map[string]any{"nombre": "Z", "permisos": []string{"eventos:ver"}}
	b.espera(b.pedir("GET", "/api/usuarios", token, nil), 403, "sin_permiso")
	b.espera(b.pedir("POST", "/api/roles", token, cuerpo), 403, "sin_permiso")
	b.espera(b.pedir("PUT", rutaRol(r.ID), token, cuerpo), 403, "sin_permiso")
	b.espera(b.pedir("DELETE", rutaRol(r.ID), token, nil), 403, "sin_permiso")
	s, ctx, a := NewService(b.db, b.rev), context.Background(), Actor{ID: u.ID, Rol: r.ID}
	_, e1 := s.Roles(ctx, a)
	_, e2 := s.CrearRol(ctx, a, DatosRol{})
	_, e3 := s.EditarRol(ctx, a, int64(r.ID), DatosRol{})
	for i, err := range []error{e1, e2, e3, s.EliminarRol(ctx, a, int64(r.ID))} {
		if !errors.Is(err, ErrSinPermiso) {
			t.Errorf("servicio %d: %v", i+1, err)
		}
	}
}

// Eliminar un rol mientras se lo dan a alguien: gana uno, y nunca queda una cuenta sin rol.
func TestEliminarRolMientrasSeAsigna(t *testing.T) {
	b := nuevoBanco(t)
	_, admin := b.persona(authz.RolAdministrador)
	for i := range 8 {
		r := b.crearRol(admin, fmt.Sprintf("Rol %d", i), "eventos:ver")
		datos := alta()
		datos["correo"], datos["rol"] = fmt.Sprintf("p%d@ejemplo.test", i), int(r.ID)
		var borrar, crear int
		var wg sync.WaitGroup
		wg.Go(func() { borrar = b.pedir("DELETE", rutaRol(r.ID), admin, nil).Code })
		wg.Go(func() { crear = b.pedir("POST", "/api/usuarios", admin, datos).Code })
		wg.Wait()
		if !(borrar == 204 && crear == 422) && !(borrar == 409 && crear == 201) {
			t.Fatalf("borrar = %d, crear = %d", borrar, crear)
		}
	}
}

// Restaurar no reactiva la cuenta si no pudo cerrar antes sus sesiones viejas.
func TestRestaurarCierraAntesDeActivar(t *testing.T) {
	b := nuevoBanco(t)
	_, admin := b.persona(authz.RolAdministrador)
	u, vieja := b.persona(authz.RolOperador)
	if _, err := b.db.Exec(`UPDATE usuarios SET activo = false WHERE id = $1`, u.ID); err != nil {
		t.Fatal(err)
	}
	b.rev.falla = true
	b.espera(b.pedir("POST", ruta(u.ID, "/restaurar"), admin, nil), 500, "error_interno")
	if b.contar(`SELECT count(*) FROM usuarios WHERE id = $1 AND activo`, u.ID) != 0 {
		t.Fatal("quedó activa con la sesión vieja abierta")
	}
	b.rev.falla = false
	b.espera(b.pedir("POST", ruta(u.ID, "/restaurar"), admin, nil), 200, "")
	b.espera(b.pedir("GET", "/api/perfil", vieja, nil), 401, "no_autenticado")
}
