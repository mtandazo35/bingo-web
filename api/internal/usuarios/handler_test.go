package usuarios

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"

	"bingo-web.local/api/internal/auth"
	"bingo-web.local/api/internal/authz"
	"bingo-web.local/api/internal/config"
	"bingo-web.local/api/internal/testsupport"
)

const claveNueva = "Otra-clave-larga-9"

// revocador falla a petición; si no, cierra las sesiones de verdad.
type revocador struct {
	real  auth.SessionRevoker
	falla bool
}

func (x *revocador) RevocarSesionesDeUsuario(ctx context.Context, id, excepto int64, motivo auth.Motivo) error {
	if x.falla {
		return errors.New("fallo deliberado")
	}
	return x.real.RevocarSesionesDeUsuario(ctx, id, excepto, motivo)
}

// banco monta las rutas con las sesiones reales: cada petición lleva la cookie de alguien.
type banco struct {
	t   *testing.T
	db  *sql.DB
	h   http.Handler
	rev *revocador
	log *bytes.Buffer
}

func nuevoBanco(t *testing.T) *banco {
	t.Helper()
	db := testsupport.NuevaBD(t)
	registro := &bytes.Buffer{}
	log := slog.New(slog.NewJSONHandler(registro, nil))
	sesiones := auth.NewService(db, config.Config{}).ConLogger(log)
	rev := &revocador{real: sesiones}
	mux := http.NewServeMux()
	mw := auth.NewMiddlewares(sesiones, log)
	NewHandler(NewService(db, rev), config.Config{}, log).Register(mux, mw)
	auth.NewHandler(sesiones, config.Config{}).Register(mux, mw)
	return &banco{t: t, db: db, h: mux, rev: rev, log: registro}
}

func (b *banco) persona(rol authz.Rol) (testsupport.UsuarioCreado, string) {
	b.t.Helper()
	u := testsupport.CrearUsuario(b.t, b.db, testsupport.UsuarioSemilla{Rol: rol})
	return u, b.sesion(u.ID)
}

func (b *banco) sesion(id int64) string {
	b.t.Helper()
	_, token := testsupport.CrearSesion(b.t, b.db, testsupport.SesionSemilla{UsuarioID: id})
	return token
}

func (b *banco) pedir(metodo, ruta, token string, cuerpo any) *httptest.ResponseRecorder {
	var lector io.Reader
	if cuerpo != nil {
		j, err := json.Marshal(cuerpo)
		if err != nil {
			panic(err)
		}
		lector = bytes.NewReader(j)
	}
	r := httptest.NewRequest(metodo, ruta, lector)
	r.Header.Set("Content-Type", "application/json")
	if token != "" {
		r.AddCookie(&http.Cookie{Name: auth.NombreCookie, Value: token})
	}
	w := httptest.NewRecorder()
	b.h.ServeHTTP(w, r)
	return w
}

// espera comprueba el estado y, si codigo no es vacío, el código de error; devuelve los errores por campo.
func (b *banco) espera(w *httptest.ResponseRecorder, estado int, codigo string) map[string]string {
	b.t.Helper()
	var c struct {
		Error struct {
			Codigo string
			Campos map[string]string
		}
	}
	_ = json.Unmarshal(w.Body.Bytes(), &c)
	if w.Code != estado || c.Error.Codigo != codigo {
		b.t.Fatalf("respuesta = %d %q, se esperaba %d %q: %s", w.Code, c.Error.Codigo, estado, codigo, w.Body)
	}
	return c.Error.Campos
}

func (b *banco) contar(consulta string, args ...any) int {
	b.t.Helper()
	var n int
	if err := b.db.QueryRow(consulta, args...).Scan(&n); err != nil {
		b.t.Fatal(err)
	}
	return n
}

func (b *banco) eventos(accion string) int {
	b.t.Helper()
	return b.contar(`SELECT count(*) FROM auditoria WHERE accion = $1`, accion)
}

func alta() map[string]any {
	return map[string]any{"nombre": " Eva ", "apellido": "Mora", "correo": "EVA@Ejemplo.test", "telefono": "0990000001",
		"direccion": "", "rol": 2, "clave": "Clave-inicial-1"}
}

func sin(m map[string]any, claves ...string) map[string]any {
	for _, c := range claves {
		delete(m, c)
	}
	return m
}

func ruta(id int64, resto string) string { return fmt.Sprintf("/api/usuarios/%d%s", id, resto) }

func TestCicloDeUnUsuario(t *testing.T) {
	b := nuevoBanco(t)
	_, admin := b.persona(authz.RolAdministrador)
	w := b.pedir("POST", "/api/usuarios", admin, alta())
	b.espera(w, 201, "")
	var u Usuario
	if err := json.Unmarshal(w.Body.Bytes(), &u); err != nil {
		t.Fatal(err)
	}
	if u.Nombre != "Eva" || u.Correo != "eva@ejemplo.test" || u.RolNombre != "Operador" || !u.Activo ||
		w.Header().Get("Location") != ruta(u.ID, "") {
		t.Fatalf("usuario inesperado: %+v", u)
	}
	// Entra con la clave inicial.
	entrar := func(clave string) int {
		return b.pedir("POST", "/api/auth/login", "", map[string]string{"correo": u.Correo, "clave": clave}).Code
	}
	if c := entrar("Clave-inicial-1"); c != 200 {
		t.Fatalf("login = %d", c)
	}

	// Guardar sin cambios no audita; cambiar datos y rol deja un evento de cada uno.
	datos := sin(alta(), "clave")
	b.espera(b.pedir("PUT", ruta(u.ID, ""), admin, datos), 200, "")
	if b.eventos("usuario_editado")+b.eventos("usuario_rol_cambiado") != 0 {
		t.Fatal("una edición sin cambios quedó auditada")
	}
	datos["apellido"], datos["rol"] = "Vera", 1
	b.espera(b.pedir("PUT", ruta(u.ID, ""), admin, datos), 200, "")
	if b.eventos("usuario_editado") != 1 || b.eventos("usuario_rol_cambiado") != 1 {
		t.Fatal("falta la auditoría de la edición o del rol")
	}

	// La clave fijada sustituye a la anterior y cierra las sesiones.
	vieja := b.sesion(u.ID)
	b.espera(b.pedir("POST", ruta(u.ID, "/clave"), admin, map[string]string{"clave": claveNueva}), 204, "")
	b.espera(b.pedir("GET", "/api/perfil", vieja, nil), 401, "no_autenticado")
	if entrar("Clave-inicial-1") != 401 || entrar(claveNueva) != 200 {
		t.Fatal("la clave fijada no quedó vigente")
	}

	w = b.pedir("GET", ruta(u.ID, "/historial"), admin, nil)
	b.espera(w, 200, "")
	if !strings.Contains(w.Body.String(), `"total":4`) || !strings.Contains(w.Body.String(), `"actor_nombre":"Usuario Prueba"`) {
		t.Fatalf("historial inesperado: %s", w.Body)
	}
}

func TestSoloElAdministradorGestiona(t *testing.T) {
	b := nuevoBanco(t)
	operador, token := b.persona(authz.RolOperador)
	datos := sin(alta(), "clave")
	datos["rol"] = 1
	for _, c := range []struct {
		metodo, ruta string
		cuerpo       any
	}{
		{"GET", "/api/usuarios", nil}, {"POST", "/api/usuarios", alta()}, {"GET", ruta(operador.ID, ""), nil},
		{"PUT", ruta(operador.ID, ""), datos}, {"POST", ruta(operador.ID, "/desactivar"), nil},
		{"POST", ruta(operador.ID, "/restaurar"), nil},
		{"POST", ruta(operador.ID, "/clave"), map[string]string{"clave": claveNueva}},
		{"GET", ruta(operador.ID, "/historial"), nil}, {"GET", "/api/roles", nil},
	} {
		b.espera(b.pedir(c.metodo, c.ruta, token, c.cuerpo), 403, "sin_permiso")
		b.espera(b.pedir(c.metodo, c.ruta, "", c.cuerpo), 401, "no_autenticado")
	}
	b.espera(b.pedir("GET", "/api/perfil", "", nil), 401, "no_autenticado")

	// El servicio lo vuelve a comprobar aunque la ruta fallara.
	s, ctx, a := NewService(b.db, b.rev), context.Background(), Actor{ID: operador.ID, Rol: authz.RolOperador}
	_, e1 := s.Listar(ctx, a, Filtros{Page: 1, PageSize: 20})
	_, e2 := s.Leer(ctx, a, operador.ID)
	_, e3 := s.Crear(ctx, a, Alta{})
	_, e4 := s.Editar(ctx, a, operador.ID, Datos{})
	_, e5 := s.Activar(ctx, a, operador.ID, true)
	_, e6 := s.Historial(ctx, a, operador.ID, 1, 20)
	for i, err := range []error{e1, e2, e3, e4, e5, e6, s.FijarClave(ctx, a, operador.ID, claveNueva)} {
		if !errors.Is(err, ErrSinPermiso) {
			t.Errorf("servicio %d: %v", i+1, err)
		}
	}
	if b.contar(`SELECT count(*) FROM auditoria`) != 0 || b.contar(`SELECT count(*) FROM usuarios WHERE rol = 1`) != 0 {
		t.Fatal("un operador consiguió cambiar algo")
	}
}

func TestReglasDeNegocio(t *testing.T) {
	b := nuevoBanco(t)
	admin, token := b.persona(authz.RolAdministrador)
	otro, _ := b.persona(authz.RolOperador)
	propio := map[string]any{"nombre": "Ana", "apellido": "Paz", "correo": admin.Correo, "telefono": "",
		"direccion": "", "rol": 2}
	b.espera(b.pedir("PUT", ruta(admin.ID, ""), token, propio), 409, "ultimo_administrador")
	b.espera(b.pedir("POST", ruta(admin.ID, "/desactivar"), token, nil), 409, "auto_desactivacion")
	// La regla del último administrador también vale cuando actúa otra persona.
	s := NewService(b.db, b.rev)
	_, err := s.Activar(context.Background(), Actor{ID: otro.ID, Rol: authz.RolAdministrador}, admin.ID, false)
	if !errors.Is(err, ErrUltimoAdministrador) {
		t.Fatalf("se desactivó al último administrador: %v", err)
	}

	repetido := alta()
	repetido["correo"] = strings.ToUpper(otro.Correo)
	b.espera(b.pedir("POST", "/api/usuarios", token, repetido), 409, "correo_duplicado")
	repetido = sin(repetido, "clave")
	repetido["rol"], repetido["correo"] = 1, otro.Correo
	b.espera(b.pedir("PUT", ruta(admin.ID, ""), token, repetido), 409, "correo_duplicado")

	malo := map[string]any{"nombre": " ", "apellido": strings.Repeat("a", 101), "correo": "sin-arroba", "telefono": "12a",
		"direccion": strings.Repeat("d", 256), "rol": 9, "clave": "corta"}
	campos := b.espera(b.pedir("POST", "/api/usuarios", token, malo), 422, "validacion")
	if len(campos) != 7 {
		t.Fatalf("campos con error = %v", campos)
	}
	igual := alta()
	igual["clave"] = igual["correo"]
	if c := b.espera(b.pedir("POST", "/api/usuarios", token, igual), 422, "validacion"); c["clave"] == "" {
		t.Fatal("se aceptó una clave igual al correo")
	}

	// La clave no se cuela por la edición ni el rol por el perfil.
	b.espera(b.pedir("PUT", ruta(otro.ID, ""), token, alta()), 400, "solicitud_invalida")
	for _, campo := range []string{"rol", "activo", "correo"} {
		perfil := map[string]any{"nombre": "Ana", "apellido": "Paz", "telefono": "", "direccion": "", campo: 1}
		b.espera(b.pedir("PUT", "/api/perfil", token, perfil), 400, "solicitud_invalida")
	}
	for _, r := range []string{"/api/usuarios/999999", "/api/usuarios/abc", "/api/usuarios/999999/historial"} {
		b.espera(b.pedir("GET", r, token, nil), 404, "no_encontrado")
	}
	b.espera(b.pedir("POST", "/api/usuarios/999999/clave", token, map[string]string{"clave": claveNueva}), 404, "no_encontrado")
	for _, q := range []string{"estado=x", "orden=clave_hash", "dir=x", "rol=9", "page=0"} {
		b.espera(b.pedir("GET", "/api/usuarios?"+q, token, nil), 422, "validacion")
	}
	if n := b.contar(`SELECT count(*) FROM auditoria`); n != 0 {
		t.Fatalf("los rechazos dejaron %d eventos", n)
	}
}

func TestDesactivarYRestaurar(t *testing.T) {
	b := nuevoBanco(t)
	_, admin := b.persona(authz.RolAdministrador)
	u, token := b.persona(authz.RolOperador)
	b.espera(b.pedir("GET", "/api/perfil", token, nil), 200, "")
	for range 2 { // la segunda vez no audita de nuevo
		b.espera(b.pedir("POST", ruta(u.ID, "/desactivar"), admin, nil), 200, "")
		b.espera(b.pedir("GET", "/api/perfil", token, nil), 401, "no_autenticado")
	}
	for range 2 {
		b.espera(b.pedir("POST", ruta(u.ID, "/restaurar"), admin, nil), 200, "")
		b.espera(b.pedir("GET", "/api/perfil", token, nil), 401, "no_autenticado")
	}
	if b.eventos("usuario_desactivado") != 1 || b.eventos("usuario_restaurado") != 1 {
		t.Fatal("la repetición quedó auditada")
	}

	// Si falla el cierre de sesiones, el cambio queda hecho y el reintento lo completa.
	token = b.sesion(u.ID)
	b.rev.falla = true
	b.espera(b.pedir("POST", ruta(u.ID, "/desactivar"), admin, nil), 500, "error_interno")
	activas := `SELECT count(*) FROM sesiones WHERE usuario_id = $1 AND revocada_en IS NULL`
	if b.contar(`SELECT count(*) FROM usuarios WHERE id = $1 AND NOT activo`, u.ID) != 1 || b.contar(activas, u.ID) != 1 {
		t.Fatal("estado inesperado tras el fallo")
	}
	b.rev.falla = false
	b.espera(b.pedir("POST", ruta(u.ID, "/desactivar"), admin, nil), 200, "")
	if b.contar(activas, u.ID) != 0 {
		t.Fatal("el reintento no cerró la sesión")
	}
}

func TestPerfilPropio(t *testing.T) {
	b := nuevoBanco(t)
	u, token := b.persona(authz.RolOperador)
	otra := b.sesion(u.ID)
	datos := map[string]string{"nombre": "Luis", "apellido": "Gil", "telefono": "022000000", "direccion": "Calle 1"}
	w := b.pedir("PUT", "/api/perfil", token, datos)
	b.espera(w, 200, "")
	if !strings.Contains(w.Body.String(), `"nombre":"Luis"`) || b.eventos("perfil_editado") != 1 {
		t.Fatalf("perfil sin cambiar o sin auditar: %s", w.Body)
	}

	cambio := func(actual, nueva string) *httptest.ResponseRecorder {
		return b.pedir("POST", "/api/perfil/clave", token, map[string]string{"clave_actual": actual, "clave_nueva": nueva})
	}
	if c := b.espera(cambio("equivocada", claveNueva), 422, "validacion"); c["clave_actual"] == "" {
		t.Fatal("falta el error de la clave actual")
	}
	if c := b.espera(cambio("", "corta"), 422, "validacion"); len(c) != 2 {
		t.Fatalf("campos = %v", c)
	}
	b.espera(cambio(u.Clave, claveNueva), 204, "")
	b.espera(b.pedir("GET", "/api/perfil", token, nil), 200, "")
	b.espera(b.pedir("GET", "/api/perfil", otra, nil), 401, "no_autenticado")
	if b.eventos("perfil_clave_cambiada") != 1 {
		t.Fatal("falta la auditoría del cambio de clave")
	}

	// Dos intentos ya gastaron cupo (el 422 de formato no cuenta): quedan ocho.
	for range maxCambiosClave - 2 {
		b.espera(cambio("equivocada", claveNueva), 422, "validacion")
	}
	w = cambio(claveNueva, "Una-mas-larga-10")
	b.espera(w, 429, "demasiados_intentos")
	if w.Header().Get("Retry-After") == "" {
		t.Fatal("falta Retry-After")
	}
	for range maxEdiciones - 1 {
		b.espera(b.pedir("PUT", "/api/perfil", token, datos), 200, "")
	}
	b.espera(b.pedir("PUT", "/api/perfil", token, datos), 429, "demasiados_intentos")
}

func TestListaFiltraYOrdena(t *testing.T) {
	b := nuevoBanco(t)
	admin := testsupport.CrearUsuario(t, b.db, testsupport.UsuarioSemilla{Nombre: "Zoe", Correo: "a@ejemplo.test", Rol: 1})
	token := b.sesion(admin.ID)
	testsupport.CrearUsuario(t, b.db, testsupport.UsuarioSemilla{Nombre: "ana", Correo: "m@ejemplo.test", Telefono: "0991234567"})
	testsupport.CrearUsuario(t, b.db, testsupport.UsuarioSemilla{Nombre: "Beto", Correo: "z_1@ejemplo.test", Inactivo: true})
	for _, c := range []struct{ q, nombres string }{
		{"", "ana Zoe"}, {"dir=desc", "Zoe ana"}, {"orden=correo", "Zoe ana"}, {"orden=rol&dir=desc", "ana Zoe"},
		{"orden=creado_en&estado=todos", "Zoe ana Beto"}, {"estado=inactivos", "Beto"}, {"rol=1", "Zoe"},
		{"q=12345", "ana"}, {"q=z_1&estado=todos", "Beto"}, {"q=%25", ""}, {"page_size=1&page=2", "Zoe"},
	} {
		w := b.pedir("GET", "/api/usuarios?"+c.q, token, nil)
		b.espera(w, 200, "")
		var p struct{ Items []Usuario }
		if err := json.Unmarshal(w.Body.Bytes(), &p); err != nil {
			t.Fatal(err)
		}
		var nombres []string
		for _, u := range p.Items {
			nombres = append(nombres, u.Nombre)
		}
		if got := strings.Join(nombres, " "); got != c.nombres {
			t.Errorf("%q: %q, se esperaba %q", c.q, got, c.nombres)
		}
	}
}

func enParalelo(n int, fn func(i int) int) map[int]int {
	var mu sync.Mutex
	var wg sync.WaitGroup
	estados := map[int]int{}
	for i := range n {
		wg.Go(func() {
			c := fn(i)
			mu.Lock()
			estados[c]++
			mu.Unlock()
		})
	}
	wg.Wait()
	return estados
}

func TestConcurrencia(t *testing.T) {
	b := nuevoBanco(t)
	const n = 12
	var ids [n]int64
	for i := range ids {
		u, _ := b.persona(authz.RolAdministrador)
		ids[i] = u.ID
	}
	// Cada administrador desactiva al siguiente, todos a la vez.
	s := NewService(b.db, b.rev)
	estados := enParalelo(n, func(i int) int {
		_, err := s.Activar(context.Background(), Actor{ID: ids[i], Rol: authz.RolAdministrador}, ids[(i+1)%n], false)
		switch {
		case err == nil:
			return 200
		case errors.Is(err, ErrUltimoAdministrador):
			return 409
		}
		t.Error(err)
		return 500
	})
	if quedan := b.contar(`SELECT count(*) FROM usuarios WHERE rol = 1 AND activo`); quedan != 1 || estados[409] != 1 {
		t.Fatalf("administradores activos = %d, estados = %v", quedan, estados)
	}

	_, admin := b.persona(authz.RolAdministrador)
	estados = enParalelo(n, func(int) int { return b.pedir("POST", "/api/usuarios", admin, alta()).Code })
	if estados[201] != 1 || estados[409] != n-1 {
		t.Fatalf("altas simultáneas = %v", estados)
	}
}

func TestSinSecretosNiCambiosSinAuditoria(t *testing.T) {
	b := nuevoBanco(t)
	const centinela = "CENTINELA-HASH"
	admin, token := b.persona(authz.RolAdministrador)
	u := testsupport.CrearUsuario(t, b.db, testsupport.UsuarioSemilla{HashClave: centinela})
	datos := map[string]any{"nombre": "Eva", "apellido": "Mora", "correo": u.Correo, "telefono": "", "direccion": "", "rol": 2}
	var salida strings.Builder
	guardar := func(w *httptest.ResponseRecorder) { salida.WriteString(w.Body.String()) }
	guardar(b.pedir("GET", "/api/usuarios", token, nil))
	guardar(b.pedir("GET", ruta(u.ID, ""), token, nil))
	guardar(b.pedir("PUT", ruta(u.ID, ""), token, datos))
	guardar(b.pedir("GET", ruta(u.ID, "/historial"), token, nil))

	// Sin tabla de auditoría no se cambia nada, y el 500 no enseña el detalle.
	if _, err := b.db.Exec(`DROP TABLE auditoria`); err != nil {
		t.Fatal(err)
	}
	datos["nombre"] = "Cambiado"
	for _, c := range []struct {
		ruta   string
		metodo string
		cuerpo any
	}{
		{ruta(u.ID, ""), "PUT", datos}, {ruta(u.ID, "/desactivar"), "POST", nil},
		{ruta(u.ID, "/clave"), "POST", map[string]string{"clave": claveNueva}}, {"/api/usuarios", "POST", alta()},
		{"/api/perfil/clave", "POST", map[string]string{"clave_actual": admin.Clave, "clave_nueva": claveNueva}},
	} {
		w := b.pedir(c.metodo, c.ruta, token, c.cuerpo)
		b.espera(w, 500, "error_interno")
		guardar(w)
	}
	if b.contar(`SELECT count(*) FROM usuarios WHERE id = $1 AND activo AND nombre = 'Eva' AND clave_hash = $2`,
		u.ID, centinela) != 1 || b.contar(`SELECT count(*) FROM usuarios`) != 2 {
		t.Fatal("hubo cambios sin auditoría")
	}
	for _, secreto := range []string{centinela, claveNueva, admin.Clave, "Clave-inicial-1", "clave_hash"} {
		if strings.Contains(salida.String(), secreto) || strings.Contains(b.log.String(), secreto) {
			t.Errorf("se filtró %q", secreto)
		}
	}
	if !strings.Contains(b.log.String(), `"level":"ERROR"`) {
		t.Error("el fallo no quedó en el registro técnico")
	}
}
