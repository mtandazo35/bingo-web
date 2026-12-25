package dbx

import (
	"encoding/json"
	"net/url"
	"strings"
	"testing"
)

func TestEscaparLike(t *testing.T) {
	casos := map[string]string{
		"abc": "abc", "100%": "100!%", "a_b": "a!_b", "!": "!!", "%_!": "!%!_!!", `a\b`: `a\b`, "": "",
		"ñandú": "ñandú", "50% de_!": "50!% de!_!!",
	}
	for in, want := range casos {
		if got := EscaparLike(in); got != want {
			t.Errorf("EscaparLike(%q) = %q, esperaba %q", in, got, want)
		}
	}
}

func TestLeerPaginacion(t *testing.T) {
	casos := []struct {
		nombre         string
		consulta       string
		page, pageSize int
		campos         []string
	}{
		{"valores por defecto", "", 1, 20, nil},
		{"explícitos", "page=3&page_size=50", 3, 50, nil},
		{"con espacios", "page=%202%20&page_size=%2030%20", 2, 30, nil},
		{"page_size se recorta al tope", "page_size=250", 1, 100, nil},
		{"page_size justo en el tope", "page_size=100", 1, 100, nil},
		{"page en el tope", "page=1000000", 1000000, 20, nil},
		{"page más allá del tope", "page=1000001", 1, 20, []string{"page"}},
		{"page cero", "page=0", 1, 20, []string{"page"}},
		{"page negativo", "page=-1", 1, 20, []string{"page"}},
		{"page no numérico", "page=abc", 1, 20, []string{"page"}},
		{"page decimal", "page=1.5", 1, 20, []string{"page"}},
		{"page_size cero", "page_size=0", 1, 20, []string{"page_size"}},
		{"page_size negativo", "page_size=-5", 1, 20, []string{"page_size"}},
		{"page_size no numérico", "page_size=x", 1, 20, []string{"page_size"}},
		{"los dos mal a la vez", "page=0&page_size=x", 1, 20, []string{"page", "page_size"}},
	}
	for _, c := range casos {
		q, err := url.ParseQuery(c.consulta)
		if err != nil {
			t.Fatal(err)
		}
		campos := map[string]string{}
		page, size := LeerPaginacion(q, campos)
		if page != c.page || size != c.pageSize {
			t.Errorf("%s: page=%d page_size=%d, esperaba %d y %d", c.nombre, page, size, c.page, c.pageSize)
		}
		if len(campos) != len(c.campos) {
			t.Errorf("%s: campos con error %v, esperaba %v", c.nombre, campos, c.campos)
		}
		for _, k := range c.campos {
			if campos[k] == "" {
				t.Errorf("%s: faltaba el error de %q: %v", c.nombre, k, campos)
			}
		}
	}
}

func TestPaginacionValidaYDesplazamiento(t *testing.T) {
	validas := [][2]int{{1, 1}, {1, 100}, {PaginaMaxima, 20}, {5, 20}}
	for _, v := range validas {
		if !PaginacionValida(v[0], v[1]) {
			t.Errorf("(%d, %d) debía ser válida", v[0], v[1])
		}
	}
	invalidas := [][2]int{{0, 20}, {-1, 20}, {1, 0}, {1, -1}, {1, 101}, {PaginaMaxima + 1, 20}}
	for _, v := range invalidas {
		if PaginacionValida(v[0], v[1]) {
			t.Errorf("(%d, %d) debía ser inválida", v[0], v[1])
		}
	}
	if Desplazamiento(1, 20) != 0 || Desplazamiento(3, 20) != 40 || Desplazamiento(2, 100) != 100 {
		t.Error("Desplazamiento mal calculado")
	}
}

// `items` es SIEMPRE un arreglo: `[]`, nunca `null`.
func TestNuevaPagina_ItemsNuncaNull(t *testing.T) {
	type fila struct {
		ID int `json:"id"`
	}
	b, err := json.Marshal(NuevaPagina[fila](nil, 1, 20, 0))
	if err != nil {
		t.Fatal(err)
	}
	if got := string(b); got != `{"items":[],"page":1,"page_size":20,"total":0}` {
		t.Errorf("página vacía: %s", got)
	}
	b, _ = json.Marshal(NuevaPagina([]fila{{ID: 3}}, 2, 10, 11))
	if got := string(b); got != `{"items":[{"id":3}],"page":2,"page_size":10,"total":11}` {
		t.Errorf("página con datos: %s", got)
	}
	if strings.Contains(string(b), "null") {
		t.Error("no debía haber null")
	}
}
