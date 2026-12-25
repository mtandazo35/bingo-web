package registros

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"net/url"
	"slices"
	"strings"
	"testing"
	"time"

	"bingo-web.local/api/internal/auditoria"
	"bingo-web.local/api/internal/auth"
	"bingo-web.local/api/internal/authz"
	"bingo-web.local/api/internal/config"
	"bingo-web.local/api/internal/dbx"
	"bingo-web.local/api/internal/testsupport"
)

type banco struct {
	t   *testing.T
	db  *sql.DB
	h   http.Handler
	log *bytes.Buffer
}

func nuevoBanco(t *testing.T) *banco {
	t.Helper()
	db, registro := testsupport.NuevaBD(t), &bytes.Buffer{}
	log := slog.New(slog.NewJSONHandler(registro, nil))
	mux := http.NewServeMux()
	NewHandler(NewService(db), log).Register(mux, auth.NewMiddlewares(auth.NewService(db, config.Config{}).ConLogger(log), log))
	return &banco{t, db, mux, registro}
}

func (b *banco) persona(rol authz.Rol, nombre string) (int64, string) {
	b.t.Helper()
	u := testsupport.CrearUsuario(b.t, b.db, testsupport.UsuarioSemilla{Rol: rol, Nombre: nombre, Apellido: "Mora"})
	_, token := testsupport.CrearSesion(b.t, b.db, testsupport.SesionSemilla{UsuarioID: u.ID})
	return u.ID, token
}

func (b *banco) ejecutar(consulta string, args ...any) {
	b.t.Helper()
	if _, err := b.db.Exec(consulta, args...); err != nil {
		b.t.Fatal(err)
	}
}

func (b *banco) pedir(ruta, token string) *httptest.ResponseRecorder {
	r := httptest.NewRequest("GET", ruta, nil)
	if token != "" {
		r.AddCookie(&http.Cookie{Name: auth.NombreCookie, Value: token})
	}
	w := httptest.NewRecorder()
	b.h.ServeHTTP(w, r)
	return w
}

func leer[T any](b *banco, ruta, token string) dbx.Pagina[T] {
	b.t.Helper()
	w := b.pedir(ruta, token)
	var p dbx.Pagina[T]
	if err := json.Unmarshal(w.Body.Bytes(), &p); w.Code != http.StatusOK || err != nil {
		b.t.Fatalf("%s = %d %v: %s", ruta, w.Code, err, w.Body)
	}
	return p
}

func TestSoloQuienTienePermiso(t *testing.T) {
	b := nuevoBanco(t)
	_, operador := b.persona(authz.RolOperador, "Olga")
	for _, ruta := range []string{"/api/auditoria", "/api/accesos"} {
		if w := b.pedir(ruta, ""); w.Code != http.StatusUnauthorized {
			t.Errorf("%s sin sesión = %d", ruta, w.Code)
		}
		if w := b.pedir(ruta, operador); w.Code != http.StatusForbidden {
			t.Errorf("%s como operador = %d", ruta, w.Code)
		}
		// La ruta corta antes de mirar los filtros: sin ese control sería un 422.
		if w := b.pedir(ruta+"?page=0", operador); w.Code != http.StatusForbidden {
			t.Errorf("%s como operador con filtros malos = %d", ruta, w.Code)
		}
	}
	s := NewService(b.db)
	f := Filtros{Page: 1, PageSize: 20}
	if _, err := s.Auditoria(context.Background(), auth.Principal{Rol: authz.RolOperador, Permisos: testsupport.PermisosOperador}, f); !errors.Is(err, ErrSinPermiso) {
		t.Errorf("servicio de auditoría sin permiso: %v", err)
	}
	if _, err := s.Accesos(context.Background(), auth.Principal{Rol: authz.RolOperador, Permisos: testsupport.PermisosOperador}, f); !errors.Is(err, ErrSinPermiso) {
		t.Errorf("servicio de accesos sin permiso: %v", err)
	}
}

func TestAuditoriaFiltraYNombra(t *testing.T) {
	b := nuevoBanco(t)
	ana, token := b.persona(authz.RolAdministrador, "Ana")
	luis, _ := b.persona(authz.RolOperador, "Luis")
	if p := leer[Cambio](b, "/api/auditoria", token); p.Items == nil || p.Total != 0 {
		t.Fatalf("lista vacía: %+v", p)
	}
	registrar := func(actor int64, accion, tipo string, id int64, detalle any, cuando string) {
		t.Helper()
		if err := dbx.ConTx(context.Background(), b.db, func(tx *sql.Tx) error {
			return auditoria.Registrar(context.Background(), tx, auditoria.Evento{ActorID: actor, Accion: accion,
				ObjetivoTipo: tipo, ObjetivoID: id, Detalle: detalle, IP: "192.0.2.1"})
		}); err != nil {
			t.Fatal(err)
		}
		b.ejecutar(`UPDATE auditoria SET creado_en = $1 WHERE id = (SELECT max(id) FROM auditoria)`, cuando)
	}
	registrar(0, "usuario_creado", "usuario", ana, nil, "2026-03-01T12:00:00Z")
	// Las 23:30 del 2 de marzo en Ecuador ya son el día 3 en UTC.
	registrar(ana, "usuario_editado", "usuario", luis, map[string]any{"cambios": map[string]any{}}, "2026-03-03T04:30:00Z")
	registrar(luis, "evento_eliminado", "evento", 999, map[string]any{"titulo": "Bingo 100%"}, "2026-03-04T12:00:00Z")

	todo := leer[Cambio](b, "/api/auditoria", token)
	if todo.Total != 3 || len(todo.Items) != 3 {
		t.Fatalf("total = %d", todo.Total)
	}
	eliminado, editado, sistema := todo.Items[0], todo.Items[1], todo.Items[2]
	if eliminado.ObjetivoNombre != "Bingo 100%" || eliminado.ObjetivoExiste || eliminado.ActorNombre != "Luis Mora" {
		t.Errorf("eliminado: %+v", eliminado)
	}
	if editado.ObjetivoNombre != "Luis Mora" || !editado.ObjetivoExiste || *editado.ActorID != ana || editado.IP != "192.0.2.1" ||
		!editado.CreadoEn.Equal(time.Date(2026, 3, 3, 4, 30, 0, 0, time.UTC)) {
		t.Errorf("editado: %+v", editado)
	}
	if sistema.ActorID != nil || sistema.ActorNombre != "" || string(sistema.Detalle) != "null" {
		t.Errorf("sistema: %+v", sistema)
	}
	for consulta, acciones := range map[string]string{
		"q=luis":                            "evento_eliminado usuario_editado",
		"q=" + url.QueryEscape("100%"):      "evento_eliminado",
		"q=" + url.QueryEscape("1%0"):       "",
		"accion=usuario_editado":            "usuario_editado",
		"tipo=evento":                       "evento_eliminado",
		"desde=2026-03-02&hasta=2026-03-02": "usuario_editado",
		"desde=2026-03-03":                  "evento_eliminado",
		"hasta=2026-03-01":                  "usuario_creado",
		"page=2&page_size=2":                "usuario_creado",
	} {
		p := leer[Cambio](b, "/api/auditoria?"+consulta, token)
		var vistas []string
		for _, c := range p.Items {
			vistas = append(vistas, c.Accion)
		}
		if got := strings.Join(vistas, " "); got != acciones {
			t.Errorf("%s = %q, se esperaba %q", consulta, got, acciones)
		}
		if !strings.Contains(consulta, "page") && p.Total != int64(len(p.Items)) {
			t.Errorf("%s: total %d con %d filas", consulta, p.Total, len(p.Items))
		}
	}
}

func TestAccesosFiltra(t *testing.T) {
	b := nuevoBanco(t)
	ana, token := b.persona(authz.RolAdministrador, "Ana")
	for i, x := range []struct {
		resultado string
		usuario   any
	}{{"ok", ana}, {"clave_incorrecta", ana}, {"usuario_inexistente", nil}, {"salida", ana}, {"sesion_revocada", ana}, {"pendiente", nil}} {
		b.ejecutar(`INSERT INTO accesos (usuario_id, correo, ip, resultado, creado_en) VALUES ($1, $2, '192.0.2.9', $3, $4)`,
			x.usuario, x.resultado+"@ejemplo.test", x.resultado, time.Date(2026, 3, 1+i, 12, 0, 0, 0, time.UTC))
	}
	for consulta, esperados := range map[string]string{
		"":                                  "sesion_revocada salida usuario_inexistente clave_incorrecta ok",
		"resultado=fallidos":                "usuario_inexistente clave_incorrecta",
		"resultado=ok":                      "ok",
		"resultado=salida":                  "salida",
		"resultado=sesion_revocada":         "sesion_revocada",
		"q=ana":                             "sesion_revocada salida clave_incorrecta ok",
		"q=inexistente%40":                  "usuario_inexistente",
		"q=INEXISTENTE":                     "usuario_inexistente",
		"q=192.0.2.9&hasta=2026-03-01":      "ok",
		"desde=2026-03-04&hasta=2026-03-04": "salida",
	} {
		var vistos []string
		p := leer[Acceso](b, "/api/accesos?"+consulta, token)
		for _, a := range p.Items {
			vistos = append(vistos, a.Resultado)
		}
		if got := strings.Join(vistos, " "); got != esperados || p.Total != int64(len(vistos)) {
			t.Errorf("%q = %q (total %d), se esperaba %q", consulta, got, p.Total, esperados)
		}
	}
}

func TestFiltrosInvalidosYSoloLectura(t *testing.T) {
	b := nuevoBanco(t)
	_, token := b.persona(authz.RolAdministrador, "Ana")
	for consulta, campo := range map[string]string{
		"accion=DROP%20TABLE": "accion", "tipo=otro": "tipo", "resultado=pendiente": "resultado", "desde=ayer": "desde",
		"hasta=2026-02-30": "hasta", "desde=2026-03-02&hasta=2026-03-01": "hasta", "page=0": "page", "q=%00": "q",
	} {
		w := b.pedir("/api/auditoria?"+consulta, token)
		var c struct {
			Error struct{ Campos map[string]string }
		}
		_ = json.Unmarshal(w.Body.Bytes(), &c)
		if w.Code != http.StatusUnprocessableEntity || c.Error.Campos[campo] == "" || len(c.Error.Campos) != 1 {
			t.Errorf("%s = %d %v", consulta, w.Code, c.Error.Campos)
		}
	}
	for _, metodo := range []string{"POST", "PUT", "PATCH", "DELETE"} {
		for _, ruta := range []string{"/api/auditoria", "/api/accesos"} {
			w := httptest.NewRecorder()
			b.h.ServeHTTP(w, httptest.NewRequest(metodo, ruta, nil))
			if !slices.Contains([]int{http.StatusNotFound, http.StatusMethodNotAllowed}, w.Code) {
				t.Errorf("%s %s = %d", metodo, ruta, w.Code)
			}
		}
	}
	b.ejecutar(`ALTER TABLE accesos RENAME TO accesos_rotos`)
	if w := b.pedir("/api/accesos", token); w.Code != http.StatusInternalServerError || strings.Contains(w.Body.String(), "accesos") {
		t.Errorf("fallo de la base = %d %s", w.Code, w.Body)
	}
	if !strings.Contains(b.log.String(), "fallo al leer registros") {
		t.Error("el fallo no quedó en el registro técnico")
	}
}
