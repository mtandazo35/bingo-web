package dbx

import (
	"net/url"
	"strconv"
	"strings"
)

// Paginación del contrato (docs/contrato.md §2): `page` desde 1 y `page_size` por
// defecto 20, con tope 100.
const (
	PageSizePorDefecto = 20
	PageSizeMaximo     = 100
	// PaginaMaxima es el tope de `page`: más allá es un 422 (nadie tiene un millón de
	// páginas y un OFFSET enorme obliga a la base a recorrerlo todo).
	PaginaMaxima = 1_000_000
	// QMaxCaracteres es el largo máximo del texto de búsqueda `q`.
	QMaxCaracteres = 100
)

// Pagina es una página de un listado con la forma del contrato:
// `{ "items": [...], "page": 1, "page_size": 20, "total": 134 }`.
type Pagina[T any] struct {
	Items    []T   `json:"items"`
	Page     int   `json:"page"`
	PageSize int   `json:"page_size"`
	Total    int64 `json:"total"`
}

// NuevaPagina arma la página. `items` es SIEMPRE un arreglo (`[]`, nunca `null`),
// aunque llegue nil: un cliente puede recorrerlo sin comprobar nada.
func NuevaPagina[T any](items []T, page, pageSize int, total int64) *Pagina[T] {
	if items == nil {
		items = []T{}
	}
	return &Pagina[T]{Items: items, Page: page, PageSize: pageSize, Total: total}
}

// LeerPaginacion lee `page` (desde 1) y `page_size` (por defecto 20, tope 100). Un
// valor no numérico, menor que 1 o (en `page`) mayor que PaginaMaxima se anota en
// campos con el nombre del parámetro; un `page_size` mayor que el tope se RECORTA.
func LeerPaginacion(q url.Values, campos map[string]string) (page, pageSize int) {
	page, pageSize = 1, PageSizePorDefecto
	if v := strings.TrimSpace(q.Get("page")); v != "" {
		n, err := strconv.Atoi(v)
		if err != nil || n < 1 || n > PaginaMaxima {
			campos["page"] = "Debe ser un número entero mayor que 0."
		} else {
			page = n
		}
	}
	if v := strings.TrimSpace(q.Get("page_size")); v != "" {
		n, err := strconv.Atoi(v)
		if err != nil || n < 1 {
			campos["page_size"] = "Debe ser un número entero mayor que 0."
		} else {
			pageSize = min(n, PageSizeMaximo)
		}
	}
	return page, pageSize
}

// PaginacionValida dice si page y pageSize están dentro de lo admitido. Los
// servicios la usan para volver a validar (defensa en profundidad) aunque el
// manejador ya lo haya hecho.
func PaginacionValida(page, pageSize int) bool {
	return page >= 1 && page <= PaginaMaxima && pageSize >= 1 && pageSize <= PageSizeMaximo
}

// Desplazamiento es el OFFSET de una página (page desde 1).
func Desplazamiento(page, pageSize int) int { return (page - 1) * pageSize }

// EscaparLike prepara el texto de búsqueda para un `LIKE $1 ESCAPE '!'` (o ILIKE): la
// persona no puede introducir comodines (%, _) ni el propio carácter de escape, que se
// buscan literalmente. Se usa '!' y no la barra invertida (el escape por defecto de
// LIKE en PostgreSQL) para que la consulta diga siempre su escape. El patrón final lo arma quien llama
// ("%" + EscaparLike(q) + "%").
func EscaparLike(s string) string {
	return strings.NewReplacer("!", "!!", "%", "!%", "_", "!_").Replace(s)
}
