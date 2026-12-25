package auth

import (
	"context"
	"errors"
	"strings"
	"sync"
	"testing"

	"bingo-web.local/api/internal/authz"
	"bingo-web.local/api/internal/password"
	"bingo-web.local/api/internal/testsupport"
)

func TestCrearAdministradorInicialYErrores(t *testing.T) {
	db := testsupport.NuevaBD(t)
	clave, err := CrearAdministradorInicial(context.Background(), db,
		" ADMIN@LOCAL.TEST ", "Admin", "Inicial")
	if err != nil {
		t.Fatal(err)
	}
	var hash string
	var rol int
	var activo bool
	if err := db.QueryRow("SELECT clave_hash, rol, activo FROM usuarios WHERE correo = $1",
		"admin@local.test").Scan(&hash, &rol, &activo); err != nil {
		t.Fatal(err)
	}
	if len(clave) != 24 || !password.Verify(hash, clave) || rol != int(authz.RolAdministrador) || !activo {
		t.Fatalf("usuario inicial inválido: rol=%d activo=%v longitud_clave=%d", rol, activo, len(clave))
	}
	var accion, detalle string
	if err := db.QueryRow("SELECT accion, detalle::text FROM auditoria").Scan(&accion, &detalle); err != nil {
		t.Fatal(err)
	}
	if accion != "usuario_creado" || strings.Contains(detalle, clave) {
		t.Fatalf("evento inseguro o inválido: %s %s", accion, detalle)
	}
	if _, err := CrearAdministradorInicial(context.Background(), db,
		"otro@local.test", "Otro", "Admin"); !errors.Is(err, ErrYaHayAdministrador) {
		t.Fatalf("segunda creación = %v", err)
	}
	if err := db.QueryRow("SELECT count(*) FROM usuarios").Scan(&rol); err != nil || rol != 1 {
		t.Fatalf("usuarios = %d, error = %v", rol, err)
	}
}

func TestCrearAdministradorInicialCorreoUsadoEInvalido(t *testing.T) {
	db := testsupport.NuevaBD(t)
	testsupport.CrearUsuario(t, db, testsupport.UsuarioSemilla{Correo: "usado@local.test"})
	if _, err := CrearAdministradorInicial(context.Background(), db,
		"usado@local.test", "Admin", "Inicial"); !errors.Is(err, ErrCorreoEnUso) {
		t.Fatalf("correo repetido = %v", err)
	}
	for _, correo := range []string{"", "@local.test", "a@", "a@@b", "a b@local.test"} {
		if _, err := CrearAdministradorInicial(context.Background(), db, correo, "A", "B"); !errors.Is(err, ErrCorreoInvalido) {
			t.Errorf("correo %q = %v", correo, err)
		}
	}
	usuario := testsupport.CrearUsuario(t, db, testsupport.UsuarioSemilla{
		Correo: "inactivo@local.test", Rol: authz.RolAdministrador, Inactivo: true,
	})
	_ = usuario
	if _, err := CrearAdministradorInicial(context.Background(), db,
		"nuevo@local.test", "Admin", "Inicial"); err != nil {
		t.Fatalf("crear con administrador inactivo = %v", err)
	}
}

func TestCrearAdministradorInicialConcurrente(t *testing.T) {
	db := testsupport.NuevaBD(t)
	const llamadas = 2
	var grupo sync.WaitGroup
	grupo.Add(llamadas)
	errores := make(chan error, llamadas)
	for i := 0; i < llamadas; i++ {
		go func() {
			defer grupo.Done()
			_, err := CrearAdministradorInicial(context.Background(), db,
				"admin@local.test", "Admin", "Inicial")
			errores <- err
		}()
	}
	grupo.Wait()
	close(errores)
	creados := 0
	for err := range errores {
		if err == nil {
			creados++
		} else if !errors.Is(err, ErrYaHayAdministrador) {
			t.Errorf("llamada concurrente = %v", err)
		}
	}
	if creados != 1 {
		t.Fatalf("creaciones exitosas = %d, esperado 1", creados)
	}
}

func TestCorreoInicialValidoLimite(t *testing.T) {
	correo := "a@" + strings.Repeat("b", 98)
	if !correoInicialValido(correo) || correoInicialValido(correo+"b") {
		t.Fatal("validación del límite de 100 caracteres incorrecta")
	}
}
