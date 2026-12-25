package httpx

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// ---------------------------------------------------------- ErrorConExtra / ErrorEnUso

func TestErrorConExtra_FormatoYOrdenEstable(t *testing.T) {
	rec := httptest.NewRecorder()
	ErrorConExtra(rec, http.StatusConflict, "descripcion_duplicada", "Ya existe una zona con ese nombre.",
		map[string]any{"existente_id": 3, "existente_activa": false})

	if rec.Code != 409 || !strings.HasPrefix(rec.Header().Get("Content-Type"), "application/json") {
		t.Fatalf("estado o tipo incorrectos: %d %q", rec.Code, rec.Header().Get("Content-Type"))
	}
	// Mismo sobre {"error": {...}} que el resto; codigo y mensaje primero, los propios después y ordenados.
	const esperado = `{"error":{"codigo":"descripcion_duplicada","mensaje":"Ya existe una zona con ese nombre.","existente_activa":false,"existente_id":3}}` + "\n"
	if rec.Body.String() != esperado {
		t.Errorf("cuerpo:\n%s\nesperado:\n%s", rec.Body.String(), esperado)
	}
	// Y lo entiende quien lee el formato único del contrato.
	e := cuerpoError(t, rec)
	if e.Codigo != "descripcion_duplicada" || e.Mensaje == "" || e.Campos != nil || e.ReintentarEnSegundos != nil {
		t.Errorf("error inesperado: %+v", e)
	}
}

func TestErrorConExtra_SinExtraEsUnErrorNormal(t *testing.T) {
	for _, extra := range []map[string]any{nil, {}} {
		rec := httptest.NewRecorder()
		ErrorConExtra(rec, http.StatusConflict, "x_duplicado", "Duplicado.", extra)
		const esperado = `{"error":{"codigo":"x_duplicado","mensaje":"Duplicado."}}` + "\n"
		if rec.Body.String() != esperado {
			t.Errorf("cuerpo: %s", rec.Body.String())
		}
	}
}

// Los campos propios nunca pisan al código, al mensaje ni a los campos de validación.
func TestErrorConExtra_LasClavesReservadasNoSePisan(t *testing.T) {
	rec := httptest.NewRecorder()
	ErrorConExtra(rec, http.StatusConflict, "real", "Mensaje real.", map[string]any{
		"codigo": "falso", "mensaje": "falso", "campos": map[string]string{"a": "b"}, "uso": 1,
	})
	var crudo struct {
		Error map[string]any `json:"error"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &crudo); err != nil {
		t.Fatal(err)
	}
	if crudo.Error["codigo"] != "real" || crudo.Error["mensaje"] != "Mensaje real." {
		t.Errorf("se pisó el código o el mensaje: %v", crudo.Error)
	}
	if _, hay := crudo.Error["campos"]; hay {
		t.Errorf("`campos` es reservado (solo lo escribe ErrorValidacion): %v", crudo.Error)
	}
	if crudo.Error["uso"] != float64(1) {
		t.Errorf("el campo propio `uso` debía conservarse: %v", crudo.Error)
	}
}

// Un valor que no se puede serializar es un error del programador: nunca un cuerpo vacío.
func TestErrorConExtra_ValorNoSerializableDa500Completo(t *testing.T) {
	rec := httptest.NewRecorder()
	ErrorConExtra(rec, http.StatusConflict, "x", "y", map[string]any{"mal": make(chan int)})
	e := cuerpoError(t, rec)
	if rec.Code != 500 || e.Codigo != "error_interno" {
		t.Errorf("esperaba el 500 genérico y fue %d %+v", rec.Code, e)
	}
}

func TestErrorEnUso_409ConElRecuento(t *testing.T) {
	rec := httptest.NewRecorder()
	ErrorEnUso(rec, "zona_en_uso", "La zona está en uso.", map[string]int64{"rangos_ip": 2, "contratos": 87})
	if rec.Code != 409 {
		t.Fatalf("estado %d, esperaba 409", rec.Code)
	}
	var r struct {
		Error struct {
			Codigo, Mensaje string
			Uso             map[string]int64
		}
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &r); err != nil {
		t.Fatal(err)
	}
	if r.Error.Codigo != "zona_en_uso" || r.Error.Uso["rangos_ip"] != 2 || r.Error.Uso["contratos"] != 87 {
		t.Errorf("error inesperado: %+v", r.Error)
	}

	// Sin recuento sigue habiendo `uso` (objeto vacío, nunca null): el cliente no comprueba nada.
	rec = httptest.NewRecorder()
	ErrorEnUso(rec, "x_en_uso", "En uso.", nil)
	if !strings.Contains(rec.Body.String(), `"uso":{}`) {
		t.Errorf("uso debía ser un objeto vacío: %s", rec.Body.String())
	}
}

// ---------------------------------------------------------------------- IDDeRuta

func peticionConID(id string) *http.Request {
	r := httptest.NewRequest(http.MethodGet, "/api/x/1", nil)
	r.SetPathValue("id", id)
	return r
}

func TestIDDeRuta(t *testing.T) {
	buenos := map[string]int64{"1": 1, "7": 7, "2147483647": 2147483647}
	for txt, esperado := range buenos {
		if n, ok := IDDeRuta(peticionConID(txt), MaxIDInt32); !ok || n != esperado {
			t.Errorf("%q: (%d, %v), esperaba (%d, true)", txt, n, ok, esperado)
		}
	}
	// Todo lo que no es un entero positivo canónico que quepa en INT no puede existir.
	malos := []string{
		"", "0", "-1", "-0", "07", "+7", "7.0", "1e3", "0x10", " 7", "7 ", "٧", "７", "abc", "7a",
		"2147483648",           // desborda INT
		"99999999999999999999", // desborda int64
	}
	for _, txt := range malos {
		if n, ok := IDDeRuta(peticionConID(txt), MaxIDInt32); ok {
			t.Errorf("%q no debía aceptarse (dio %d)", txt, n)
		}
	}
}

func TestIDDeRuta_TopeSegunLaColumna(t *testing.T) {
	// BIGINT: lo que desborda INT sí cabe; lo que desborda int64 no.
	if n, ok := IDDeRuta(peticionConID("2147483648"), MaxIDInt64); !ok || n != 2147483648 {
		t.Errorf("con BIGINT debía aceptarse: (%d, %v)", n, ok)
	}
	if n, ok := IDDeRuta(peticionConID("9223372036854775807"), MaxIDInt64); !ok || n != 9223372036854775807 {
		t.Errorf("el máximo de int64 debía aceptarse: (%d, %v)", n, ok)
	}
	if _, ok := IDDeRuta(peticionConID("9223372036854775808"), MaxIDInt64); ok {
		t.Error("un id mayor que int64 no puede existir")
	}
	// Un tope propio.
	if _, ok := IDDeRuta(peticionConID("101"), 100); ok {
		t.Error("101 supera el tope 100")
	}
	if _, ok := IDDeRuta(peticionConID("100"), 100); !ok {
		t.Error("100 es el tope: debía aceptarse")
	}
}
