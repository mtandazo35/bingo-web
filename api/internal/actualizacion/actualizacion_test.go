package actualizacion

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"bingo-web.local/api/internal/auth"
	"bingo-web.local/api/internal/authz"
	"bingo-web.local/api/internal/config"
	"bingo-web.local/api/internal/dbx"
	"bingo-web.local/api/internal/testsupport"
)

type banco struct {
	t   *testing.T
	db  *sql.DB
	svc *Service
	h   http.Handler
	dir string
	// admin y operador son sus sesiones.
	admin, operador string
	adminID         int64
}

func nuevoBanco(t *testing.T) *banco {
	t.Helper()
	db, dir := testsupport.NuevaBD(t), t.TempDir()
	for _, d := range []string{"pedido", "estado"} {
		if err := os.Mkdir(filepath.Join(dir, d), 0o755); err != nil {
			t.Fatal(err)
		}
	}
	log := slog.New(slog.NewJSONHandler(&bytes.Buffer{}, nil))
	svc := NewService(db, dir, log)
	svc.instalada = Instalada{Version: "v1.2.0"}
	mux := http.NewServeMux()
	NewHandler(svc, config.Config{}, log).Register(mux, auth.NewMiddlewares(auth.NewService(db, config.Config{}).ConLogger(log), log))
	b := &banco{t: t, db: db, svc: svc, h: mux, dir: dir}
	sesion := func(rol authz.Rol) (int64, string) {
		u := testsupport.CrearUsuario(t, db, testsupport.UsuarioSemilla{Rol: rol, Nombre: "Ana", Apellido: "Pérez"})
		_, token := testsupport.CrearSesion(t, db, testsupport.SesionSemilla{UsuarioID: u.ID})
		return u.ID, token
	}
	b.adminID, b.admin = sesion(authz.RolAdministrador)
	_, b.operador = sesion(authz.RolOperador)
	return b
}

func (b *banco) escribir(nombre, contenido string) {
	b.t.Helper()
	if err := os.WriteFile(filepath.Join(b.dir, "estado", nombre), []byte(contenido), 0o644); err != nil {
		b.t.Fatal(err)
	}
}

func (b *banco) publicar(v string) {
	b.escribir("disponible.json", `{"version":"`+v+`","commit":"abc","fecha":"2026-12-25T10:00:00-05:00","notas":"Cosas","comprobado_en":"2026-12-25T15:00:00Z","error":""}`)
}

func (b *banco) pedir(metodo, ruta, cuerpo, token string) (int, string) {
	r := httptest.NewRequest(metodo, ruta, strings.NewReader(cuerpo))
	r.Header.Set("Content-Type", "application/json")
	if token != "" {
		r.AddCookie(&http.Cookie{Name: auth.NombreCookie, Value: token})
	}
	w := httptest.NewRecorder()
	b.h.ServeHTTP(w, r)
	return w.Code, w.Body.String()
}

func (b *banco) actualizar(v string) (int, string) {
	return b.pedir("POST", "/api/sistema/actualizacion", `{"version":"`+v+`"}`, b.admin)
}

func (b *banco) ver() Vista {
	b.t.Helper()
	codigo, cuerpo := b.pedir("GET", "/api/sistema/actualizacion", "", b.admin)
	var v Vista
	if err := json.Unmarshal([]byte(cuerpo), &v); codigo != http.StatusOK || err != nil {
		b.t.Fatalf("ver = %d %v %s", codigo, err, cuerpo)
	}
	return v
}

func (b *banco) contar(accion string) (n int) {
	b.t.Helper()
	if err := b.db.QueryRow(`SELECT count(*) FROM auditoria WHERE accion = $1`, accion).Scan(&n); err != nil {
		b.t.Fatal(err)
	}
	return n
}

// pedido devuelve lo que la API dejó al servidor; vacío si no dejó nada.
func (b *banco) pedido() map[string]string {
	p := map[string]string{}
	leerJSON(filepath.Join(b.dir, "pedido", pedidoActualizar), &p)
	return p
}

func TestSoloElAdministrador(t *testing.T) {
	b := nuevoBanco(t)
	b.publicar("v1.3.0")
	for _, r := range [][2]string{{"GET", ""}, {"GET", "/historial"}, {"POST", "/comprobar"}, {"POST", ""}} {
		ruta := "/api/sistema/actualizacion" + r[1]
		if c, _ := b.pedir(r[0], ruta, `{"version":"v1.3.0"}`, ""); c != 401 {
			t.Errorf("%v sin sesión = %d", r, c)
		}
		if c, _ := b.pedir(r[0], ruta, `{"version":"v1.3.0"}`, b.operador); c != 403 {
			t.Errorf("%v como operador = %d", r, c)
		}
	}
	// Ni escribiendo el permiso a mano en un rol: no es asignable.
	quien := auth.Principal{Rol: 7, Permisos: []authz.Permiso{authz.PermSistemaActualizar}}
	_, e1 := b.svc.Ver(context.Background(), quien)
	_, e2 := b.svc.Historial(context.Background(), quien, 1, 20)
	for _, err := range []error{e1, e2, b.svc.Comprobar(context.Background(), quien), b.svc.Pedir(context.Background(), quien, "v1.3.0", "")} {
		if !errors.Is(err, ErrSinPermiso) {
			t.Errorf("servicio sin permiso: %v", err)
		}
	}
	if entradas, _ := os.ReadDir(filepath.Join(b.dir, "pedido")); len(entradas) != 0 {
		t.Errorf("quedó un pedido: %v", entradas)
	}
	if c, cuerpo := b.pedir("GET", "/api/sistema/version", "", b.operador); c != 200 || !strings.Contains(cuerpo, "v1.2.0") {
		t.Errorf("versión = %d %s", c, cuerpo)
	}
	if c, _ := b.pedir("GET", "/api/sistema/version", "", ""); c != 401 {
		t.Errorf("versión sin sesión = %d", c)
	}
}

func TestSinActualizadorSoloSeVe(t *testing.T) {
	b := nuevoBanco(t)
	if v := b.ver(); v.Actualizador || v.HayNueva || v.Instalada.Version != "v1.2.0" {
		t.Errorf("vista = %+v", v)
	}
	for _, ruta := range []string{"/comprobar", ""} {
		if c, cuerpo := b.pedir("POST", "/api/sistema/actualizacion"+ruta, `{"version":"v1.3.0"}`, b.admin); c != 503 || !strings.Contains(cuerpo, "actualizador_no_disponible") {
			t.Errorf("%q = %d %s", ruta, c, cuerpo)
		}
	}
	b.escribir("disponible.json", `{a medias`)
	if b.ver().Actualizador {
		t.Error("un archivo dañado no es un actualizador")
	}
}

func TestVersionesQueSeRechazan(t *testing.T) {
	b := nuevoBanco(t)
	b.publicar("v1.10.0")
	if !b.ver().HayNueva {
		t.Error("v1.10.0 es más nueva que v1.2.0")
	}
	casos := []struct {
		version, codigo string
		estado          int
	}{
		{"v1.2.0", "sin_novedades", 409}, {"v1.1.9", "version_anterior", 409}, {"v1.11.0", "version_no_disponible", 422},
		{"v1.10.0;id", "version_no_disponible", 422}, {"../v1.10.0", "version_no_disponible", 422}, {"", "version_no_disponible", 422},
	}
	for _, c := range casos {
		if estado, cuerpo := b.actualizar(c.version); estado != c.estado || !strings.Contains(cuerpo, c.codigo) {
			t.Errorf("%q = %d %s", c.version, estado, cuerpo)
		}
	}
	if len(b.pedido()) != 0 || b.contar("actualizacion_pedida") != 0 {
		t.Error("un rechazo no deja rastro")
	}
}

func TestPedirSeguirYAnotarElResultado(t *testing.T) {
	b := nuevoBanco(t)
	b.publicar("v1.3.0")
	if c, cuerpo := b.actualizar("v1.3.0"); c != 202 {
		t.Fatalf("pedir = %d %s", c, cuerpo)
	}
	p := b.pedido()
	if p["version"] != "v1.3.0" || !strings.HasPrefix(p["codigo"], "p-") || len(p) != 2 {
		t.Fatalf("pedido = %v", p)
	}
	if c, cuerpo := b.actualizar("v1.3.0"); c != 409 || !strings.Contains(cuerpo, "actualizacion_en_curso") || b.pedido()["codigo"] != p["codigo"] {
		t.Errorf("segundo pedido = %d %s", c, cuerpo)
	}
	if v := b.ver(); v.EnCurso == nil || v.EnCurso.Hasta != "v1.3.0" || v.EnCurso.Pasos == nil || v.Ultima != nil {
		t.Errorf("recién pedida: %+v", v)
	}
	comun := `{"codigo":"` + p["codigo"] + `","origen":"panel","desde":"v1.2.0","hasta":"v1.3.0","inicio":"2026-12-25T15:00:00Z",`
	b.escribir("estado.json", comun+`"fin":null,"en_curso":true,"resultado":"","pasos":[{"nombre":"comprobar","estado":"hecho"},{"nombre":"respaldo","estado":"en_curso"}]}`)
	if v := b.ver(); v.EnCurso == nil || len(v.EnCurso.Pasos) != 2 {
		t.Errorf("en marcha: %+v", v.EnCurso)
	}
	b.escribir("estado.json", comun+`"fin":"2026-12-25T15:05:00Z","en_curso":false,"resultado":"revertida","paso_fallido":"salud","mensaje":"No responde.","respaldo":"x.dump","pasos":[]}`)
	var grupo sync.WaitGroup
	for range 6 {
		grupo.Go(func() {
			if err := b.svc.sincronizar(context.Background()); err != nil {
				t.Error(err)
			}
		})
	}
	grupo.Wait()
	v := b.ver()
	if v.EnCurso != nil || v.Ultima == nil || v.Ultima.Resultado != "revertida" || v.Ultima.PasoFallido != "salud" ||
		v.Ultima.Respaldo != "x.dump" || v.Ultima.PedidoPorNombre != "Ana Pérez" || *v.Ultima.PedidoPor != b.adminID {
		t.Errorf("terminada: %+v", v.Ultima)
	}
	if b.contar("actualizacion_pedida") != 1 || b.contar("actualizacion_terminada") != 1 {
		t.Error("una auditoría por hecho")
	}
	if c, _ := b.actualizar("v1.3.0"); c != 202 {
		t.Errorf("tras terminar se puede repetir: %d", c)
	}
}

func TestLanzadaPorConsola(t *testing.T) {
	b := nuevoBanco(t)
	b.publicar("v1.3.0")
	comun := `{"codigo":"c-1","origen":"comando","desde":"v1.1.0","hasta":"v1.2.0","inicio":"2026-12-25T15:00:00Z",`
	b.escribir("estado.json", comun+`"fin":null,"en_curso":true,"pasos":[]}`)
	if v := b.ver(); v.EnCurso == nil {
		t.Error("también se ve la de consola")
	}
	if c, _ := b.actualizar("v1.3.0"); c != 409 || len(b.pedido()) != 0 {
		t.Errorf("pedir con una de consola en marcha = %d", c)
	}
	b.escribir("estado.json", comun+`"fin":"2026-12-25T15:05:00Z","en_curso":false,"resultado":"correcta","mensaje":"ok","pasos":[]}`)
	b.ver()
	_, cuerpo := b.pedir("GET", "/api/sistema/actualizacion/historial", "", b.admin)
	var p dbx.Pagina[Actualizacion]
	if err := json.Unmarshal([]byte(cuerpo), &p); err != nil || p.Total != 1 || p.Items[0].Origen != "comando" || p.Items[0].PedidoPor != nil {
		t.Errorf("historial = %s", cuerpo)
	}
	b.ver()
	if b.contar("actualizacion_terminada") != 1 {
		t.Error("se anota una sola vez")
	}
}

func TestPedidoQueNadieAtiende(t *testing.T) {
	b := nuevoBanco(t)
	b.publicar("v1.3.0")
	b.actualizar("v1.3.0")
	adelantar := func(d time.Duration) { b.svc.ahora = func() time.Time { return time.Now().Add(d) } }
	adelantar(esperaDeRecogida - time.Minute)
	if b.ver().EnCurso == nil {
		t.Fatal("aún está a tiempo")
	}
	adelantar(esperaDeRecogida + time.Minute)
	if v := b.ver(); v.EnCurso != nil || v.Ultima.Resultado != "abortada" || len(b.pedido()) != 0 {
		t.Errorf("sin atender: %+v", v)
	}
	// Recogido pero sin noticias: se espera más, porque puede estar trabajando.
	b.actualizar("v1.3.0")
	os.Remove(filepath.Join(b.dir, "pedido", pedidoActualizar))
	if b.ver().EnCurso == nil {
		t.Fatal("ya lo recogió: hay que esperar")
	}
	adelantar(esperaDeSenales + time.Minute)
	if b.ver().EnCurso != nil {
		t.Error("nunca dio señales")
	}
}

func TestSinPoderEscribirNoQuedaAbierta(t *testing.T) {
	b := nuevoBanco(t)
	b.publicar("v1.3.0")
	os.Remove(filepath.Join(b.dir, "pedido"))
	if c, _ := b.actualizar("v1.3.0"); c != 503 {
		t.Errorf("= %d", c)
	}
	if v := b.ver(); v.EnCurso != nil || v.Ultima == nil || v.Ultima.Resultado != "abortada" {
		t.Errorf("vista = %+v", v)
	}
}

func TestComparar(t *testing.T) {
	orden := []string{"desarrollo", "v0.0.0", "v0.9.9", "v1.2.0", "v1.10.0", "v2.0.0", "v9999.9999.9999"}
	for i, a := range orden {
		for j, c := range orden {
			if got := comparar(a, c); (got < 0) != (i < j) || (got == 0) != (i == j) {
				t.Errorf("comparar(%s, %s) = %d", a, c, got)
			}
		}
	}
}
