package juego

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"sync"
	"testing"

	"bingo-web.local/api/internal/auth"
	"bingo-web.local/api/internal/authz"
	"bingo-web.local/api/internal/config"
	"bingo-web.local/api/internal/eventos"
	"bingo-web.local/api/internal/testsupport"
)

const (
	llena = "1111111111110111111111111"
	equis = "1000101010000000101010001"
)

// autenticador toma el rol de la cabecera X-Rol; sin ella no hay sesión.
type autenticador struct{}

func (autenticador) Autenticar(r *http.Request) (*auth.Principal, error) {
	var rol int
	if _, err := fmt.Sscan(r.Header.Get("X-Rol"), &rol); err != nil {
		return nil, auth.ErrNoAutenticado
	}
	if rol == 3 {
		return &auth.Principal{UsuarioID: 8, Rol: 3, Permisos: []authz.Permiso{authz.PermEventosVer}}, nil
	}
	return &auth.Principal{UsuarioID: 7, Rol: authz.Rol(rol), Permisos: testsupport.PermisosOperador}, nil
}

type banco struct {
	t       *testing.T
	db      *sql.DB
	h       http.Handler
	eventos *eventos.Service
	id      int64
}

// nuevoBanco crea un bingo con una tabla X y otra llena, y las hojas pedidas.
func nuevoBanco(t *testing.T, hojas int) *banco {
	t.Helper()
	db := testsupport.NuevaBD(t)
	log := slog.New(slog.NewTextHandler(io.Discard, nil))
	mux := http.NewServeMux()
	NewHandler(NewService(db), config.Config{}, log).Register(mux, auth.NewMiddlewares(autenticador{}, log))
	b := &banco{t: t, db: db, h: mux, eventos: eventos.NewService(db)}
	e, err := b.eventos.Crear(context.Background(), eventos.Actor{ID: 7}, eventos.Entrada{Titulo: "Bingo", Color: "#1e3a5f",
		TablasPorHoja: 2, Figuras: []string{equis, llena}, NumeroInicial: 1})
	if err != nil {
		t.Fatal(err)
	}
	b.id = e.ID
	if hojas > 0 {
		if _, err := b.eventos.Generar(context.Background(), eventos.Actor{ID: 7}, e.ID, hojas); err != nil {
			t.Fatal(err)
		}
	}
	return b
}

type m = map[string]any

func (b *banco) pedir(metodo, ruta, rol string, cuerpo any) *httptest.ResponseRecorder {
	b.t.Helper()
	j, err := json.Marshal(cuerpo)
	if err != nil {
		b.t.Fatal(err)
	}
	r := httptest.NewRequest(metodo, fmt.Sprintf("/api/eventos/%d/juego%s", b.id, ruta), bytes.NewReader(j))
	r.Header.Set("Content-Type", "application/json")
	if rol != "" {
		r.Header.Set("X-Rol", rol)
	}
	w := httptest.NewRecorder()
	b.h.ServeHTTP(w, r)
	return w
}

func leerComo[T any](b *banco, w *httptest.ResponseRecorder) T {
	b.t.Helper()
	var v T
	if err := json.Unmarshal(w.Body.Bytes(), &v); w.Code != 200 || err != nil {
		b.t.Fatalf("respuesta = %d %v: %s", w.Code, err, w.Body)
	}
	return v
}

func (b *banco) ok(ruta string, cuerpo m) Partida {
	b.t.Helper()
	return *leerComo[Estado](b, b.pedir("POST", ruta, "2", cuerpo)).Partida
}

func (b *banco) falla(w *httptest.ResponseRecorder, estado int, codigo string) {
	b.t.Helper()
	var c struct{ Error struct{ Codigo string } }
	_ = json.Unmarshal(w.Body.Bytes(), &c)
	if w.Code != estado || c.Error.Codigo != codigo {
		b.t.Fatalf("respuesta = %d %q, se esperaba %d %q: %s", w.Code, c.Error.Codigo, estado, codigo, w.Body)
	}
}

func (b *banco) hoja(numero int) eventos.Hoja {
	b.t.Helper()
	h, err := b.eventos.Hojas(context.Background(), b.id, numero, numero)
	if err != nil || len(h) != 1 {
		b.t.Fatalf("hoja %d: %v", numero, err)
	}
	return h[0]
}

func (b *banco) auditados(accion string) int {
	b.t.Helper()
	var n int
	if err := b.db.QueryRow(`SELECT count(*) FROM auditoria WHERE accion = $1 AND objetivo_id = $2 AND actor_id = 7`, accion, b.id).Scan(&n); err != nil {
		b.t.Fatal(err)
	}
	return n
}

func TestPartidaCompleta(t *testing.T) {
	b := nuevoBanco(t, 40)
	if e := leerComo[Estado](b, b.pedir("GET", "", "2", nil)); e.Partida != nil || e.Anteriores == nil || e.Evento.Hojas != 40 {
		t.Fatalf("antes de jugar: %+v", e)
	}
	p := b.ok("/abrir", m{"tablas": []int{1}})
	if p.Numero != 1 || !p.Abierta || p.Bolas == nil || p.Ganadores == nil {
		t.Fatalf("partida nueva: %+v", p)
	}
	b.falla(b.pedir("POST", "/abrir", "2", m{"tablas": []int{2}}), 409, "partida_abierta")

	// Se cantan los números de la tabla X de la hoja 5; el último se deja para el final.
	hoja := b.hoja(5)
	var suyos []int
	for _, n := range hoja.Cartones[0] {
		if n > 0 {
			suyos = append(suyos, n)
		}
	}
	for i, n := range suyos[:7] {
		p = b.ok("/cantar", m{"partida": p.ID, "numero": n, "cantadas": i})
	}
	b.falla(b.pedir("POST", "/cantar", "2", m{"partida": p.ID, "numero": suyos[0], "cantadas": 7}), 409, "numero_repetido")
	c := leerComo[Comprobacion](b, b.pedir("GET", "/hoja/"+strings.ToLower(hoja.Codigo), "2", nil))
	if c.Hoja != 5 || len(c.Tablas) != 1 || !slices.Equal(c.Tablas[0].Faltan, suyos[7:]) || c.Tablas[0].Bola != 0 {
		t.Fatalf("a falta de uno: %+v", c)
	}
	// Por el número impreso sale la misma hoja, con el código que debe llevar.
	for _, n := range []string{"5", "00005"} {
		if x := leerComo[Comprobacion](b, b.pedir("GET", "/hoja/"+n, "2", nil)); x.Hoja != 5 || x.Codigo != hoja.Codigo || !slices.Equal(x.Tablas[0].Faltan, suyos[7:]) {
			t.Fatalf("por número %s: %+v", n, x)
		}
	}
	for _, n := range []string{"0", "9999999"} {
		b.falla(b.pedir("GET", "/hoja/"+n, "2", nil), 404, "no_encontrado")
	}
	b.falla(b.pedir("POST", "/premiar", "2", m{"partida": p.ID, "codigo": hoja.Codigo, "tabla": 1}), 409, "carton_incompleto")

	p = b.ok("/cantar", m{"partida": p.ID, "numero": suyos[7], "cantadas": 7})
	// Una bola más: la hoja se completó en la 8, no ahora.
	p = b.ok("/cantar", m{"partida": p.ID, "numero": 0, "cantadas": 8})
	if len(p.Bolas) != 9 || !slices.Equal(p.Bolas[:8], suyos) {
		t.Fatalf("bolas = %v", p.Bolas)
	}
	if c = leerComo[Comprobacion](b, b.pedir("GET", "/hoja/"+hoja.Codigo, "2", nil)); c.Tablas[0].Bola != 8 || c.Tablas[0].Ganador {
		t.Fatalf("completa: %+v", c)
	}
	if x := leerComo[Completos](b, b.pedir("GET", "/completos", "2", nil)); x.Total < 1 || x.Hojas[0] != (Ganador{Hoja: 5, Tabla: 1, Bola: 8}) {
		t.Fatalf("completos: %+v", x)
	}
	// La tabla 2 no se juega, aunque la hoja sea buena.
	b.falla(b.pedir("POST", "/premiar", "2", m{"partida": p.ID, "codigo": hoja.Codigo, "tabla": 2}), 409, "carton_incompleto")
	for range 2 {
		p = b.ok("/premiar", m{"partida": p.ID, "codigo": hoja.Codigo, "tabla": 1})
	}
	if len(p.Ganadores) != 1 || p.Ganadores[0].Bola != 8 || b.auditados("ganador_anotado") != 1 {
		t.Fatalf("ganadores: %+v", p.Ganadores)
	}
	b.falla(b.pedir("POST", "/anular", "2", m{"partida": p.ID, "cantadas": 9}), 409, "con_ganadores")
	b.ok("/quitar-premio", m{"partida": p.ID, "hoja": 5, "tabla": 1})
	ultima := p.Bolas[8]
	if p = b.ok("/anular", m{"partida": p.ID, "cantadas": 9}); len(p.Bolas) != 8 || slices.Contains(p.Bolas, ultima) || len(p.Ganadores) != 0 {
		t.Fatalf("tras anular: %+v", p)
	}
	// Desde el tablero se anota por el número de hoja, con la misma comprobación.
	b.falla(b.pedir("POST", "/premiar", "2", m{"partida": p.ID, "hoja": 5, "tabla": 2}), 409, "carton_incompleto")
	b.falla(b.pedir("POST", "/premiar", "2", m{"partida": p.ID, "hoja": 999, "tabla": 1}), 404, "no_encontrado")
	b.falla(b.pedir("POST", "/premiar", "2", m{"partida": p.ID, "tabla": 1}), 404, "no_encontrado")
	if p = b.ok("/premiar", m{"partida": p.ID, "hoja": 5, "tabla": 1}); len(p.Ganadores) != 1 || p.Ganadores[0] != (Ganador{Hoja: 5, Tabla: 1, Bola: 8}) {
		t.Fatalf("por número de hoja: %+v", p.Ganadores)
	}
	if p = b.ok("/cerrar", m{"partida": p.ID}); p.Abierta || p.CerradaEn == nil {
		t.Fatalf("cerrada: %+v", p)
	}
	b.falla(b.pedir("POST", "/cantar", "2", m{"partida": p.ID, "numero": 0, "cantadas": 8}), 409, "partida_cerrada")
	var detalle string
	if err := b.db.QueryRow(`SELECT detalle::text FROM auditoria WHERE accion = 'partida_cerrada'`).Scan(&detalle); err != nil ||
		!strings.Contains(detalle, `"ganadoras": [5]`) || !strings.Contains(detalle, `"bolas": [`+strings.Trim(strings.ReplaceAll(fmt.Sprint(suyos), " ", ", "), "[]")) {
		t.Fatalf("la auditoría no guardó la serie: %v %s", err, detalle)
	}
	if p = b.ok("/reabrir", m{"partida": p.ID}); !p.Abierta || len(p.Bolas) != 8 {
		t.Fatalf("reabierta: %+v", p)
	}
	b.ok("/cerrar", m{"partida": p.ID})
	// Otra partida empieza limpia y la primera queda en las anteriores.
	b.ok("/abrir", m{"tablas": []int{1, 2}})
	e := leerComo[Estado](b, b.pedir("GET", "", "2", nil))
	if e.Partida.Numero != 2 || len(e.Partida.Bolas) != 0 || len(e.Anteriores) != 1 || len(e.Anteriores[0].Ganadores) != 1 {
		t.Fatalf("segunda partida: %+v", e)
	}
	if c = leerComo[Comprobacion](b, b.pedir("GET", "/hoja/"+hoja.Codigo, "2", nil)); len(c.Tablas) != 2 {
		t.Fatalf("con todas las tablas: %+v", c)
	}
	// Una pantalla que se quedó en la primera partida no puede tocar la segunda.
	b.falla(b.pedir("POST", "/cantar", "2", m{"partida": p.ID, "numero": 0, "cantadas": 0}), 409, "partida_cambio")
	b.falla(b.pedir("POST", "/reabrir", "2", m{"partida": p.ID}), 409, "partida_cambio")
}

// Al azar salen los 75, sin repetir, y con todos cantados todas las tablas en juego están completas.
func TestSacarTodasAlAzar(t *testing.T) {
	b := nuevoBanco(t, 10)
	p := b.ok("/abrir", m{"tablas": []int{2}})
	for i := range MaxBola {
		p = b.ok("/cantar", m{"partida": p.ID, "numero": 0, "cantadas": i})
	}
	orden := slices.Clone(p.Bolas)
	slices.Sort(orden)
	if len(slices.Compact(orden)) != MaxBola || orden[0] != 1 || orden[MaxBola-1] != MaxBola || slices.IsSorted(p.Bolas) {
		t.Fatalf("bolas = %v", p.Bolas)
	}
	b.falla(b.pedir("POST", "/cantar", "2", m{"partida": p.ID, "numero": 0, "cantadas": 75}), 409, "sin_numeros")
	if c := leerComo[Completos](b, b.pedir("GET", "/completos", "2", nil)); c.Total != 10 || c.AUno != 0 {
		t.Fatalf("completos: %+v", c)
	}
}

// Lo que falta para tener un ganador, bola a bola, contra la cuenta hecha hoja por hoja.
func TestCuantoFaltaParaGanar(t *testing.T) {
	b := nuevoBanco(t, 12)
	p := b.ok("/abrir", m{"tablas": []int{1, 2}, "desde": 3, "hasta": 9})
	for i := range MaxBola + 1 {
		faltan, cercanos := MaxBola, 0
		for n := 3; n <= 9; n++ {
			for _, carton := range b.hoja(n).Cartones {
				quedan := 0
				for _, x := range carton {
					if x > 0 && !slices.Contains(p.Bolas, x) {
						quedan++
					}
				}
				if quedan < faltan {
					faltan, cercanos = quedan, 0
				}
				if quedan == faltan {
					cercanos++
				}
			}
		}
		if c := leerComo[Completos](b, b.pedir("GET", "/completos", "2", nil)); c.Faltan != faltan || c.Cercanos != cercanos {
			t.Fatalf("con %d bolas dice %d (%d tablas) y son %d (%d)", i, c.Faltan, c.Cercanos, faltan, cercanos)
		}
		if i < MaxBola {
			p = b.ok("/cantar", m{"partida": p.ID, "numero": 0, "cantadas": i})
		}
	}
}

// Los bingos de antes no traen la opción guardada: siguen con su rótulo.
func TestElTableroSabeSiLaHojaEsUnaSolaTabla(t *testing.T) {
	b := nuevoBanco(t, 1)
	for _, c := range []struct {
		sql    string
		quiere bool
	}{
		{`UPDATE eventos SET encabezado = encabezado - 'sin_rotulo'`, false},
		{`UPDATE eventos SET encabezado = encabezado || '{"sin_rotulo": true}'`, true},
	} {
		if _, err := b.db.Exec(c.sql); err != nil {
			t.Fatal(err)
		}
		if e := leerComo[Estado](b, b.pedir("GET", "", "2", nil)); e.Evento.SinRotulo != c.quiere {
			t.Errorf("%s: %v", c.sql, e.Evento.SinRotulo)
		}
	}
}

// Terminar vale con una sola jugada, cierra la que esté en curso y no deja empezar otra hasta continuar.
func TestTerminarElBingo(t *testing.T) {
	b := nuevoBanco(t, 3)
	b.falla(b.pedir("POST", "/terminar", "2", m{"partida": 0}), 409, "partida_cambio")
	p := b.ok("/abrir", m{"tablas": []int{2}})
	b.falla(b.pedir("POST", "/terminar", "2", m{"partida": p.ID + 1}), 409, "partida_cambio")
	for range 2 {
		if e := leerComo[Estado](b, b.pedir("POST", "/terminar", "2", m{"partida": p.ID})); !e.Evento.Terminado || e.Partida.Abierta {
			t.Fatalf("terminado: %+v", e)
		}
	}
	if b.auditados("bingo_terminado") != 1 || b.auditados("partida_cerrada") != 1 {
		t.Fatal("la auditoría debe decir una vez que terminó y que se cerró la jugada")
	}
	b.falla(b.pedir("POST", "/abrir", "2", m{"tablas": []int{1}}), 409, "bingo_terminado")
	b.falla(b.pedir("POST", "/reabrir", "2", m{"partida": p.ID}), 409, "bingo_terminado")
	if e := leerComo[Estado](b, b.pedir("POST", "/continuar", "2", m{"partida": p.ID})); e.Evento.Terminado || e.Partida.Abierta {
		t.Fatalf("continuado: %+v", e)
	}
	b.ok("/abrir", m{"tablas": []int{1}})
}

// Doble clic o dos operadores a la vez: solo sale una bola.
func TestCantarALaVez(t *testing.T) {
	b := nuevoBanco(t, 1)
	p := b.ok("/abrir", m{"tablas": []int{1}})
	estados := make([]int, 8)
	var wg sync.WaitGroup
	for i := range estados {
		wg.Go(func() {
			estados[i] = b.pedir("POST", "/cantar", "2", m{"partida": p.ID, "numero": 0, "cantadas": 0}).Code
		})
	}
	wg.Wait()
	slices.Sort(estados)
	if estados[0] != 200 || estados[1] != 409 || estados[7] != 409 {
		t.Fatalf("estados = %v", estados)
	}
	if e := leerComo[Estado](b, b.pedir("GET", "", "2", nil)); len(e.Partida.Bolas) != 1 {
		t.Fatalf("bolas = %v", e.Partida.Bolas)
	}
}

// Durante una partida no nacen hojas nuevas (podrían salir ya ganadoras) ni se archiva el bingo.
func TestElBingoQuedaQuietoMientrasSeJuega(t *testing.T) {
	b := nuevoBanco(t, 0)
	ctx, yo := context.Background(), eventos.Actor{ID: 7}
	b.falla(b.pedir("POST", "/abrir", "2", m{"tablas": []int{1}}), 409, "sin_hojas")
	if _, err := b.eventos.Generar(ctx, yo, b.id, 1); err != nil {
		t.Fatal(err)
	}
	p := b.ok("/abrir", m{"tablas": []int{1}})
	if _, err := b.eventos.Generar(ctx, yo, b.id, 1); err != eventos.ErrEnJuego {
		t.Fatalf("generar en juego: %v", err)
	}
	if _, err := b.eventos.Archivar(ctx, yo, b.id, true); err != eventos.ErrEnJuego {
		t.Fatalf("archivar en juego: %v", err)
	}
	if err := b.eventos.Eliminar(ctx, yo, b.id); err != eventos.ErrEnJuego {
		t.Fatalf("eliminar en juego: %v", err)
	}
	b.ok("/cerrar", m{"partida": p.ID})
	if _, err := b.eventos.Archivar(ctx, yo, b.id, true); err != nil {
		t.Fatal(err)
	}
	b.falla(b.pedir("POST", "/reabrir", "2", m{"partida": p.ID}), 409, "evento_archivado")
	b.falla(b.pedir("POST", "/abrir", "2", m{"tablas": []int{1}}), 409, "evento_archivado")
	if err := b.eventos.Eliminar(ctx, yo, b.id); err != nil {
		t.Fatalf("eliminar con partidas: %v", err)
	}
	b.falla(b.pedir("GET", "", "2", nil), 404, "no_encontrado")
}

func TestPermisosYDatosInvalidos(t *testing.T) {
	b := nuevoBanco(t, 1)
	escribir := []string{"/abrir", "/cantar", "/anular", "/cerrar", "/reabrir", "/terminar", "/continuar", "/premiar", "/quitar-premio"}
	for _, ruta := range []string{"", "/completos", "/hoja/ABCD2345"} {
		b.falla(b.pedir("GET", ruta, "", nil), 401, "no_autenticado")
	}
	for _, ruta := range escribir {
		b.falla(b.pedir("POST", ruta, "", m{}), 401, "no_autenticado")
		b.falla(b.pedir("POST", ruta, "3", m{}), 403, "sin_permiso")
	}
	// Quien solo mira ve el tablero, pero no qué hojas están ganando.
	b.falla(b.pedir("GET", "/completos", "3", nil), 403, "sin_permiso")
	if w := b.pedir("GET", "", "3", nil); w.Code != 200 {
		t.Fatalf("tablero = %d", w.Code)
	}
	if c := leerComo[Completos](b, b.pedir("GET", "/completos", "2", nil)); c.Hojas == nil || c.Total != 0 {
		t.Fatalf("sin partida: %+v", c)
	}
	b.falla(b.pedir("POST", "/anular", "2", m{"partida": 1, "cantadas": 0}), 409, "partida_cambio")
	for _, malo := range []m{{}, {"tablas": []int{0}}, {"tablas": []int{1, 3}}, {"tablas": []int{1}, "desde": 1, "hasta": 2},
		{"tablas": []int{1}, "desde": 1}, {"tablas": []int{1}, "hasta": 1}} {
		b.falla(b.pedir("POST", "/abrir", "2", malo), 422, "validacion")
	}
	p := b.ok("/abrir", m{"tablas": []int{1}})
	b.falla(b.pedir("POST", "/anular", "2", m{"partida": p.ID, "cantadas": 0}), 409, "sin_numeros")
	for _, n := range []int{-1, 76} {
		b.falla(b.pedir("POST", "/cantar", "2", m{"partida": p.ID, "numero": n, "cantadas": 0}), 422, "validacion")
	}
	for _, codigo := range []string{"ABCD2345", "ABC", "ABCD234%25", "ABCDO123"} {
		b.falla(b.pedir("GET", "/hoja/"+codigo, "2", nil), 404, "no_encontrado")
	}
	// Una hoja de otro bingo no vale en este.
	otro := nuevoBanco(t, 1)
	b.falla(b.pedir("GET", "/hoja/"+otro.hoja(1).Codigo, "2", nil), 404, "no_encontrado")
}

// Se juegan dos tablas de las tres primeras hojas: las demás hojas ni cuentan ni se pueden premiar.
func TestSoloLasTablasYHojasElegidas(t *testing.T) {
	b := nuevoBanco(t, 10)
	p := b.ok("/abrir", m{"tablas": []int{2, 1, 2}, "desde": 1, "hasta": 3})
	if !slices.Equal(p.Tablas, []int{1, 2}) || p.HojaDesde != 1 || p.HojaHasta != 3 {
		t.Fatalf("partida: %+v", p)
	}
	for i := range MaxBola {
		p = b.ok("/cantar", m{"partida": p.ID, "numero": 0, "cantadas": i})
	}
	if c := leerComo[Completos](b, b.pedir("GET", "/completos", "2", nil)); c.Total != 6 {
		t.Fatalf("completos: %+v", c)
	}
	dentro, fuera := b.hoja(3), b.hoja(4)
	if c := leerComo[Comprobacion](b, b.pedir("GET", "/hoja/3", "2", nil)); !c.EnJuego || len(c.Tablas) != 2 {
		t.Fatalf("dentro: %+v", c)
	}
	if c := leerComo[Comprobacion](b, b.pedir("GET", "/hoja/4", "2", nil)); c.EnJuego || c.Codigo != fuera.Codigo {
		t.Fatalf("fuera: %+v", c)
	}
	b.falla(b.pedir("POST", "/premiar", "2", m{"partida": p.ID, "codigo": fuera.Codigo, "tabla": 1}), 409, "carton_incompleto")
	b.ok("/premiar", m{"partida": p.ID, "codigo": dentro.Codigo, "tabla": 2})
}
