package eventos

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"image"
	"image/png"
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

// autenticador toma el rol de la cabecera X-Rol; sin ella no hay sesión.
type autenticador struct{}

func (autenticador) Autenticar(r *http.Request) (*auth.Principal, error) {
	var rol int
	if _, err := fmt.Sscan(r.Header.Get("X-Rol"), &rol); err != nil {
		return nil, auth.ErrNoAutenticado
	}
	return &auth.Principal{UsuarioID: 7, Rol: authz.Rol(rol), Permisos: testsupport.PermisosOperador}, nil
}

type banco struct {
	t  *testing.T
	db *sql.DB
	h  http.Handler
}

func nuevoBanco(t *testing.T) *banco {
	t.Helper()
	db := testsupport.NuevaBD(t)
	log := slog.New(slog.NewTextHandler(io.Discard, nil))
	mux := http.NewServeMux()
	NewHandler(NewService(db), config.Config{}, log).Register(mux, auth.NewMiddlewares(autenticador{}, log))
	return &banco{t: t, db: db, h: mux}
}

func (b *banco) pedir(metodo, ruta, rol string, cuerpo any) *httptest.ResponseRecorder {
	b.t.Helper()
	var lector io.Reader
	if s, ok := cuerpo.(string); ok {
		lector = strings.NewReader(s)
	} else if cuerpo != nil {
		j, err := json.Marshal(cuerpo)
		if err != nil {
			b.t.Fatal(err)
		}
		lector = bytes.NewReader(j)
	}
	r := httptest.NewRequest(metodo, ruta, lector)
	r.Header.Set("Content-Type", "application/json")
	if rol != "" {
		r.Header.Set("X-Rol", rol)
	}
	w := httptest.NewRecorder()
	b.h.ServeHTTP(w, r)
	return w
}

func (b *banco) evento(w *httptest.ResponseRecorder, estado int) Evento {
	b.t.Helper()
	if w.Code != estado {
		b.t.Fatalf("estado = %d, se esperaba %d: %s", w.Code, estado, w.Body)
	}
	var e Evento
	if err := json.Unmarshal(w.Body.Bytes(), &e); err != nil {
		b.t.Fatal(err)
	}
	return e
}

func (b *banco) error(w *httptest.ResponseRecorder, estado int, codigo string) map[string]string {
	b.t.Helper()
	var c struct {
		Error struct {
			Codigo string
			Campos map[string]string
		}
	}
	_ = json.Unmarshal(w.Body.Bytes(), &c)
	if w.Code != estado || c.Error.Codigo != codigo {
		b.t.Fatalf("respuesta = %d %s, se esperaba %d %s: %s", w.Code, c.Error.Codigo, estado, codigo, w.Body)
	}
	return c.Error.Campos
}

func (b *banco) contar(consulta string) int {
	b.t.Helper()
	var n int
	if err := b.db.QueryRow(consulta).Scan(&n); err != nil {
		b.t.Fatal(err)
	}
	return n
}

func valida() Entrada {
	return Entrada{Titulo: "  Gran   Bingo ", Organizador: "Comité 100%", Fecha: "2027-01-02", Hora: "14:00",
		Valor: "$ 2,00", Centro: "Libre", Premios: []string{"Canasta", " "}, Color: "#1E3A5F", TablasPorHoja: 4,
		Figuras: []string{llena, llena, equis, "1111111111111111111111111"}, NumeroInicial: 1}
}

func TestCicloDeUnEvento(t *testing.T) {
	b := nuevoBanco(t)
	e := b.evento(b.pedir("POST", "/api/eventos", "2", valida()), 201)
	if e.Titulo != "Gran Bingo" || len(e.Premios) != 1 || e.Color != "#1e3a5f" || e.Fecha != "2027-01-02" ||
		e.Figuras[3] != llenaConCentro || !e.Encabezado.Textos || e.Imagenes == nil || e.Hojas != 0 {
		t.Fatalf("evento mal normalizado: %+v", e)
	}
	ruta := fmt.Sprintf("/api/eventos/%d", e.ID)
	e = b.evento(b.pedir("POST", ruta+"/hojas", "2", map[string]int{"cantidad": 300}), 201)
	if e.Hojas != 300 || e.UltimoNumero != 300 {
		t.Fatalf("hojas = %d, último = %d", e.Hojas, e.UltimoNumero)
	}

	// La hoja leída dos veces es idéntica y respeta la figura de cada tabla.
	w1, w2 := b.pedir("GET", ruta+"/hojas/300", "2", nil), b.pedir("GET", ruta+"/hojas/300", "2", nil)
	if w1.Code != 200 || w1.Body.String() != w2.Body.String() {
		t.Fatal("la misma hoja no salió igual dos veces")
	}
	var hoja Hoja
	if err := json.Unmarshal(w1.Body.Bytes(), &hoja); err != nil {
		t.Fatal(err)
	}
	if len(hoja.Codigo) != 8 || len(hoja.Cartones) != 4 || hoja.Cartones[2][1] != 0 || hoja.Cartones[2][0] == 0 {
		t.Fatalf("hoja mal formada: %+v", hoja)
	}
	b.error(b.pedir("GET", ruta+"/hojas/301", "2", nil), 404, "no_encontrado")

	// Los textos se pueden corregir; la forma de las tablas ya impresas, no.
	in := valida()
	in.Lugar = "Cancha central"
	if b.evento(b.pedir("PUT", ruta, "2", in), 200).Lugar != "Cancha central" {
		t.Fatal("no guardó el lugar")
	}
	in.Figuras[0] = equis
	b.error(b.pedir("PUT", ruta, "2", in), 409, "evento_con_hojas")

	// Duplicar copia la configuración, no las hojas.
	d := b.evento(b.pedir("POST", ruta+"/duplicar", "2", nil), 201)
	if d.ID == e.ID || d.Hojas != 0 || d.Lugar != "Cancha central" || d.Fecha != "" {
		t.Fatalf("duplicado = %+v", d)
	}

	b.evento(b.pedir("POST", ruta+"/archivar", "2", nil), 200)
	b.evento(b.pedir("POST", ruta+"/archivar", "2", nil), 200)
	b.error(b.pedir("POST", ruta+"/hojas", "2", map[string]int{"cantidad": 1}), 409, "evento_archivado")
	if n := b.contar(`SELECT count(*) FROM auditoria WHERE accion = 'evento_archivado' AND actor_id = 7`); n != 1 {
		t.Fatalf("archivar dos veces auditó %d veces", n)
	}
	if w := b.pedir("DELETE", ruta, "2", nil); w.Code != 204 {
		t.Fatalf("eliminar = %d", w.Code)
	}
	if n := b.contar(`SELECT count(*) FROM cartones`); n != 0 {
		t.Fatalf("quedaron %d cartones", n)
	}
	b.error(b.pedir("GET", ruta, "2", nil), 404, "no_encontrado")
}

func TestPermisos(t *testing.T) {
	b := nuevoBanco(t)
	e := b.evento(b.pedir("POST", "/api/eventos", "1", valida()), 201)
	id := fmt.Sprintf("/api/eventos/%d", e.ID)
	rutas := [][2]string{{"GET", "/api/eventos"}, {"POST", "/api/eventos"}, {"GET", id}, {"PUT", id}, {"DELETE", id},
		{"POST", id + "/duplicar"}, {"POST", id + "/archivar"}, {"POST", id + "/restaurar"},
		{"GET", id + "/imagenes/1"}, {"GET", id + "/revision"}, {"POST", id + "/hojas"}, {"GET", id + "/hojas/1"},
		{"GET", id + "/pdf?desde=1&hasta=1"}, {"GET", id + "/muestra"}}
	for _, r := range rutas {
		b.error(b.pedir(r[0], r[1], "", "{}"), 401, "no_autenticado")
	}
	if n := b.contar(`SELECT count(*) FROM auditoria`); n != 1 {
		t.Fatalf("lo denegado dejó %d eventos de auditoría", n)
	}
	for _, malo := range []string{"0", "-1", "01", "1e3", "99999999999999999999"} {
		b.error(b.pedir("GET", "/api/eventos/"+malo, "1", nil), 404, "no_encontrado")
	}
}

func TestValidacion(t *testing.T) {
	b := nuevoBanco(t)
	casos := map[string]func(*Entrada){
		"titulo":          func(e *Entrada) { e.Titulo = " " },
		"subtitulo":       func(e *Entrada) { e.Subtitulo = strings.Repeat("ñ", 121) },
		"centro":          func(e *Entrada) { e.Centro = strings.Repeat("x", 17) },
		"fecha":           func(e *Entrada) { e.Fecha = "2027-02-30" },
		"hora":            func(e *Entrada) { e.Hora = "24:00" },
		"color":           func(e *Entrada) { e.Color = "azul" },
		"premios":         func(e *Entrada) { e.Premios = make13() },
		"tablas_por_hoja": func(e *Entrada) { e.TablasPorHoja = 3 },
		"figuras":         func(e *Entrada) { e.Figuras[1] = "1110000000000000000000000" },
		"numero_inicial":  func(e *Entrada) { e.NumeroInicial = 0 },
		"encabezado": func(e *Entrada) {
			e.Encabezado = encabezadoNormal()
			e.Encabezado.Fondo = "rojo"
		},
		"imagenes": func(e *Entrada) {
			e.Imagenes = []EntradaImagen{{Imagen: "PHN2Zy8+", Lugar: "centro", Tamano: "normal"}}
		},
	}
	for campo, romper := range casos {
		in := valida()
		romper(&in)
		campos := b.error(b.pedir("POST", "/api/eventos", "2", in), 422, "validacion")
		if len(campos) != 1 || campos[campo] == "" {
			t.Errorf("%s: campos = %v", campo, campos)
		}
	}
	b.error(b.pedir("POST", "/api/eventos", "2", `{"titulo":"x","otro":1}`), 400, "solicitud_invalida")
	in := valida()
	in.Subtitulo, in.Centro = strings.Repeat("ñ", 120), strings.Repeat("x", 16)
	e := b.evento(b.pedir("POST", "/api/eventos", "2", in), 201)
	for _, n := range []int{0, -1, MaxHojasPorPedido + 1} {
		b.error(b.pedir("POST", fmt.Sprintf("/api/eventos/%d/hojas", e.ID), "2", map[string]int{"cantidad": n}), 422, "validacion")
	}
}

func make13() []string {
	p := make([]string, 13)
	for i := range p {
		p[i] = "premio"
	}
	return p
}

// Dos personas generan a la vez: la numeración queda seguida y ningún cartón se repite.
func TestGenerarALaVez(t *testing.T) {
	b := nuevoBanco(t)
	in := valida()
	in.NumeroInicial = 101
	e := b.evento(b.pedir("POST", "/api/eventos", "2", in), 201)
	var wg sync.WaitGroup
	svc := NewService(b.db)
	for range 8 {
		wg.Go(func() {
			if _, err := svc.Generar(context.Background(), Actor{ID: 7}, e.ID, 50); err != nil {
				t.Error(err)
			}
		})
	}
	wg.Wait()
	if n := b.contar(`SELECT count(*) FROM hojas WHERE numero BETWEEN 101 AND 500`); n != 400 {
		t.Fatalf("hojas = %d", n)
	}
	if n := b.contar(`SELECT count(DISTINCT huella) FROM cartones`); n != 1600 {
		t.Fatalf("cartones distintos = %d", n)
	}
}

// Con una figura pequeña se llega justo a la mitad de las combinaciones sin repetir y luego se avisa.
func TestFiguraInsuficiente(t *testing.T) {
	b := nuevoBanco(t)
	in := valida()
	in.TablasPorHoja, in.Figuras = 1, []string{"1000010000100001000000000"}
	e := b.evento(b.pedir("POST", "/api/eventos", "2", in), 201)
	ruta := fmt.Sprintf("/api/eventos/%d/hojas", e.ID)
	b.evento(b.pedir("POST", ruta, "2", map[string]int{"cantidad": 682}), 201)
	b.error(b.pedir("POST", ruta, "2", map[string]int{"cantidad": 1}), 409, "figura_insuficiente")
	if n := b.contar(`SELECT count(DISTINCT huella) FROM cartones`); n != 682 {
		t.Fatalf("cartones distintos = %d", n)
	}
}

func enBase64(t *testing.T, m image.Image) string {
	t.Helper()
	var b bytes.Buffer
	if err := png.Encode(&b, m); err != nil {
		t.Fatal(err)
	}
	return base64.StdEncoding.EncodeToString(b.Bytes())
}

func TestImagenesDelEncabezado(t *testing.T) {
	b := nuevoBanco(t)
	in := valida()
	opaca := image.NewGray(image.Rect(0, 0, 40, 20))
	in.Imagenes = []EntradaImagen{{Imagen: enBase64(t, opaca), Lugar: "izquierda", Tabla: 3, Tamano: "normal"},
		{Imagen: enBase64(t, image.NewNRGBA(image.Rect(0, 0, 40, 20))), Lugar: "tabla", Tabla: 4, Tamano: "chico"}}
	e := b.evento(b.pedir("POST", "/api/eventos", "2", in), 201)
	if len(e.Imagenes) != 2 || e.Imagenes[0].Tabla != 0 || e.Imagenes[1].Tabla != 4 {
		t.Fatalf("imágenes = %+v", e.Imagenes)
	}
	ruta := fmt.Sprintf("/api/eventos/%d", e.ID)
	tipo := func(ruta string, id int64) string {
		return b.pedir("GET", fmt.Sprintf("%s/imagenes/%d", ruta, id), "2", nil).Header().Get("Content-Type")
	}
	// La que tiene transparencia sigue siendo PNG.
	if a, c := tipo(ruta, e.Imagenes[0].ID), tipo(ruta, e.Imagenes[1].ID); a != "image/jpeg" || c != "image/png" {
		t.Fatalf("tipos = %s y %s", a, c)
	}
	if w := b.pedir("GET", ruta+"/muestra", "2", nil); w.Code != 200 || !bytes.Contains(w.Body.Bytes(), []byte("/SMask")) {
		t.Fatalf("la muestra = %d o perdió la transparencia", w.Code)
	}

	// Se reordenan, se quita una y se añade otra; la conservada mantiene su id. Vale también con hojas generadas.
	b.evento(b.pedir("POST", ruta+"/hojas", "2", map[string]int{"cantidad": 1}), 201)
	quedan := e.Imagenes[1].ID
	in.Imagenes = []EntradaImagen{{Imagen: enBase64(t, opaca), Lugar: "completo", Tamano: "grande"}, {ID: quedan, Lugar: "derecha", Tamano: "normal"}}
	e = b.evento(b.pedir("PUT", ruta, "2", in), 200)
	if len(e.Imagenes) != 2 || e.Imagenes[0].Lugar != "completo" || e.Imagenes[1].ID != quedan || e.Imagenes[1].Lugar != "derecha" {
		t.Fatalf("tras editar = %+v", e.Imagenes)
	}
	if n := b.contar(`SELECT count(*) FROM evento_imagenes`); n != 2 {
		t.Fatalf("quedaron %d imágenes", n)
	}
	// La auditoría dice qué cambió, sin el contenido. Guardar lo mismo no deja rastro.
	if n := b.contar(`SELECT count(*) FROM auditoria WHERE accion = 'evento_editado' AND detalle::text LIKE '%completo%' AND detalle::text NOT LIKE '%"imagen"%'`); n != 1 {
		t.Fatalf("auditorías = %d", n)
	}
	in.Imagenes = entradasDe(e.Imagenes)
	b.evento(b.pedir("PUT", ruta, "2", in), 200)
	if n := b.contar(`SELECT count(*) FROM auditoria WHERE accion = 'evento_editado'`); n != 1 {
		t.Fatalf("guardar lo mismo auditó %d veces", n)
	}

	// Duplicar copia las imágenes, con ids propios.
	d := b.evento(b.pedir("POST", ruta+"/duplicar", "2", nil), 201)
	if len(d.Imagenes) != 2 || d.Imagenes[1].ID == quedan || tipo(fmt.Sprintf("/api/eventos/%d", d.ID), d.Imagenes[1].ID) != "image/png" {
		t.Fatalf("duplicado = %+v", d.Imagenes)
	}
	// La imagen de otro bingo ni se ve ni se puede usar desde este.
	b.error(b.pedir("GET", fmt.Sprintf("%s/imagenes/%d", ruta, d.Imagenes[0].ID), "2", nil), 404, "no_encontrado")
	for _, malas := range [][]EntradaImagen{{{ID: d.Imagenes[0].ID, Lugar: "centro", Tamano: "normal"}},
		{{ID: quedan, Lugar: "centro", Tamano: "normal"}, {ID: quedan, Lugar: "centro", Tamano: "normal"}},
		{{ID: quedan, Lugar: "arriba", Tamano: "normal"}}, {{ID: quedan, Lugar: "tabla", Tabla: 5, Tamano: "normal"}},
		{{Lugar: "centro", Tamano: "normal"}}, make([]EntradaImagen, 11)} {
		in.Imagenes = malas
		if campos := b.error(b.pedir("PUT", ruta, "2", in), 422, "validacion"); campos["imagenes"] == "" {
			t.Fatalf("campos = %v", campos)
		}
	}
}

func TestPDF(t *testing.T) {
	b := nuevoBanco(t)
	e := b.evento(b.pedir("POST", "/api/eventos", "2", valida()), 201)
	ruta := fmt.Sprintf("/api/eventos/%d", e.ID)
	if w := b.pedir("GET", ruta+"/muestra", "2", nil); w.Code != 200 || b.contar(`SELECT count(*) FROM hojas`) != 0 {
		t.Fatalf("la muestra = %d o guardó hojas", w.Code)
	}
	b.error(b.pedir("GET", ruta+"/pdf?desde=1&hasta=5", "2", nil), 404, "no_encontrado")
	b.evento(b.pedir("POST", ruta+"/hojas", "2", map[string]int{"cantidad": 5}), 201)
	w := b.pedir("GET", ruta+"/pdf?desde=2&hasta=9", "2", nil)
	if w.Code != 200 || !strings.Contains(w.Header().Get("Content-Disposition"), "hojas-2-a-5.pdf") ||
		bytes.Count(w.Body.Bytes(), []byte("/Type /Page ")) != 4 {
		t.Fatalf("pdf = %d %v", w.Code, w.Header())
	}
	for _, q := range []string{"", "?desde=3&hasta=2", "?desde=1&hasta=2001", "?desde=x&hasta=1"} {
		b.error(b.pedir("GET", ruta+"/pdf"+q, "2", nil), 422, "validacion")
	}
}

// El QR se quita y se pone también con hojas generadas, y un bingo guardado antes de existir la opción lo conserva.
func TestQROpcional(t *testing.T) {
	b := nuevoBanco(t)
	in := valida()
	e := b.evento(b.pedir("POST", "/api/eventos", "2", in), 201)
	ruta := fmt.Sprintf("/api/eventos/%d", e.ID)
	b.evento(b.pedir("POST", ruta+"/hojas", "2", map[string]int{"cantidad": 1}), 201)
	tamano := func() int {
		w := b.pedir("GET", ruta+"/pdf?desde=1&hasta=1", "2", nil)
		if w.Code != 200 {
			t.Fatalf("pdf = %d", w.Code)
		}
		return w.Body.Len()
	}
	con := tamano()
	if _, err := b.db.Exec(`UPDATE eventos SET encabezado = encabezado - 'sin_qr'`); err != nil {
		t.Fatal(err)
	}
	if de := tamano(); de != con {
		t.Fatalf("un bingo de antes cambió: %d y %d bytes", con, de)
	}
	in.Encabezado = encabezadoNormal()
	in.Encabezado.SinQR = true
	if e = b.evento(b.pedir("PUT", ruta, "2", in), 200); !e.Encabezado.SinQR {
		t.Fatal("no guardó la opción")
	}
	if e.Encabezado.SinRotulo {
		t.Fatal("por defecto cada tabla lleva su rótulo")
	}
	if sin := tamano(); sin >= con {
		t.Fatalf("sin QR ocupa %d bytes y con QR %d", sin, con)
	}
}

func (b *banco) revision(id int64) Revision {
	b.t.Helper()
	w := b.pedir("GET", fmt.Sprintf("/api/eventos/%d/revision", id), "2", nil)
	var r Revision
	if err := json.Unmarshal(w.Body.Bytes(), &r); w.Code != 200 || err != nil {
		b.t.Fatalf("revisión = %d: %s", w.Code, w.Body)
	}
	return r
}

// La misma hoja sirve para varias jugadas: todas sus tablas salen de los mismos números y ninguna otra hoja los repite.
func TestNumerosIguales(t *testing.T) {
	b := nuevoBanco(t)
	in := valida()
	in.NumerosIguales = true
	e := b.evento(b.pedir("POST", "/api/eventos", "2", in), 201)
	ruta := fmt.Sprintf("/api/eventos/%d", e.ID)
	b.evento(b.pedir("POST", ruta+"/hojas", "2", map[string]int{"cantidad": 200}), 201)
	hojas, err := NewService(b.db).Hojas(context.Background(), e.ID, 1, 200)
	if err != nil || len(hojas) != 200 {
		t.Fatalf("hojas = %d %v", len(hojas), err)
	}
	for _, h := range hojas {
		for i, c := range h.Cartones {
			for j, n := range c {
				if quiere := h.Cartones[3][j]; e.Figuras[i][j] == '1' && n != quiere || e.Figuras[i][j] == '0' && n != 0 {
					t.Fatalf("hoja %d, tabla %d, casilla %d = %d", h.Numero, i+1, j, n)
				}
			}
		}
		if h.Cartones[3][12] < 31 || h.Cartones[0][12] != 0 {
			t.Fatalf("centro: %v", h.Cartones)
		}
	}
	if r := b.revision(e.ID); r.Hojas != 200 || r.Tablas != 800 || r.Copias != 200 || r.Repetidas != 0 || r.MalFormadas != 0 {
		t.Fatalf("revisión = %+v", r)
	}
	in.NumerosIguales = false
	b.error(b.pedir("PUT", ruta, "2", in), 409, "evento_con_hojas")
}

// El comprobador no se fía de la huella guardada: encuentra una repetida aunque se cuele en la base.
func TestRevisionEncuentraLoRepetido(t *testing.T) {
	b := nuevoBanco(t)
	e := b.evento(b.pedir("POST", "/api/eventos", "2", valida()), 201)
	b.evento(b.pedir("POST", fmt.Sprintf("/api/eventos/%d/hojas", e.ID), "2", map[string]int{"cantidad": 20}), 201)
	if r := b.revision(e.ID); r.Tablas != 80 || r.Repetidas != 0 || r.MalFormadas != 0 || r.Copias != 0 || r.Lista == nil {
		t.Fatalf("recién generadas: %+v", r)
	}
	if _, err := b.db.Exec(`UPDATE cartones SET numeros = (SELECT numeros FROM cartones WHERE hoja_numero = 3 AND posicion = 1)
		WHERE hoja_numero = 9 AND posicion = 2`); err != nil {
		t.Fatal(err)
	}
	r := b.revision(e.ID)
	if r.Repetidas != 1 || len(r.Lista) != 1 || r.Lista[0] != (Repetida{Hoja: 9, Tabla: 2, OtraHoja: 3, OtraTabla: 1}) {
		t.Fatalf("con una repetida: %+v", r)
	}
	if _, err := b.db.Exec(`UPDATE cartones SET numeros = set_byte(numeros, 0, 75) WHERE hoja_numero = 1 AND posicion = 1`); err != nil {
		t.Fatal(err)
	}
	if r = b.revision(e.ID); r.MalFormadas != 1 {
		t.Fatalf("con una mal formada: %+v", r)
	}
}

func TestListado(t *testing.T) {
	b := nuevoBanco(t)
	b.evento(b.pedir("POST", "/api/eventos", "2", valida()), 201)
	otro := valida()
	otro.Organizador = "Barrio Norte"
	b.evento(b.pedir("POST", "/api/eventos", "2", otro), 201)
	total := func(ruta string) int {
		var p struct {
			Items []Evento
			Total int
		}
		w := b.pedir("GET", ruta, "2", nil)
		if err := json.Unmarshal(w.Body.Bytes(), &p); err != nil || p.Items == nil {
			t.Fatalf("%s: %s", ruta, w.Body)
		}
		return p.Total
	}
	// El % se busca como texto, no como comodín.
	for ruta, n := range map[string]int{"": 2, "?q=100%25": 1, "?q=%25": 1, "?q=norte": 1, "?q=nada": 0, "?archivados=1": 0} {
		if x := total("/api/eventos" + ruta); x != n {
			t.Errorf("%q: total = %d, se esperaba %d", ruta, x, n)
		}
	}
	b.error(b.pedir("GET", "/api/eventos?archivados=x&page=0", "2", nil), 422, "validacion")
}

// Cada acción pide su permiso: editar no permite eliminar ni jugar.
func TestPermisosSeparados(t *testing.T) {
	pedidos := map[authz.Permiso]string{authz.PermEventosGestionar: "POST /api/eventos", authz.PermEventosEliminar: "DELETE /api/eventos/9",
		authz.PermEventosVer: "GET /api/eventos/9"}
	db := testsupport.NuevaBD(t)
	log := slog.New(slog.NewTextHandler(io.Discard, nil))
	for tengo := range pedidos {
		mux := http.NewServeMux()
		NewHandler(NewService(db), config.Config{}, log).Register(mux, auth.NewMiddlewares(fijo{tengo}, log))
		for pide, pedido := range pedidos {
			metodo, ruta, _ := strings.Cut(pedido, " ")
			w := httptest.NewRecorder()
			mux.ServeHTTP(w, httptest.NewRequest(metodo, ruta, strings.NewReader("{}")))
			debe := pide == tengo || pide == authz.PermEventosVer
			if (w.Code != 403) != debe {
				t.Errorf("con %s, %s = %d", tengo, pedido, w.Code)
			}
		}
	}
}

type fijo struct{ permiso authz.Permiso }

func (f fijo) Autenticar(*http.Request) (*auth.Principal, error) {
	return &auth.Principal{UsuarioID: 7, Rol: 3, Permisos: []authz.Permiso{f.permiso}}, nil
}

// Con todos los turnos ocupados, un PDF espera su sitio; si quien lo pidió se va, no se arma.
func TestTurnoDePDF(t *testing.T) {
	h := NewHandler(nil, config.Config{}, nil)
	pedir := func(ctx context.Context) (*httptest.ResponseRecorder, func(), bool) {
		w := httptest.NewRecorder()
		soltar, ok := h.turnoDePDF(w, httptest.NewRequest("GET", "/", nil).WithContext(ctx))
		return w, soltar, ok
	}
	var soltar func()
	for range pdfsALaVez {
		_, s, ok := pedir(context.Background())
		if !ok {
			t.Fatal("debía haber sitio")
		}
		soltar = s
	}
	cancelado, cancelar := context.WithCancel(context.Background())
	cancelar()
	if w, _, ok := pedir(cancelado); ok || w.Code != 503 {
		t.Fatalf("sin sitio: %v %d", ok, w.Code)
	}
	soltar()
	if _, _, ok := pedir(context.Background()); !ok {
		t.Fatal("al soltar debe quedar sitio")
	}
}
