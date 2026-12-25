// Package httpx reúne lo común de la capa HTTP: respuestas JSON con el formato de
// error único del contrato (docs/contrato.md sección 2), decodificación estricta de
// cuerpos y los middlewares transversales.
//
// Congelado: solo lo cambia el orquestador.
package httpx

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"math"
	"mime"
	"net/http"
	"sort"
	"strconv"
)

// MaxCuerpo es el tamaño máximo de un cuerpo de entrada (1 MiB).
const MaxCuerpo = 1 << 20

// CuerpoError es el contenido de "error" en las respuestas de fallo.
type CuerpoError struct {
	Codigo               string            `json:"codigo"`
	Mensaje              string            `json:"mensaje"`
	Campos               map[string]string `json:"campos,omitempty"`
	ReintentarEnSegundos *int              `json:"reintentar_en_segundos,omitempty"`
}

type respuestaError struct {
	Error CuerpoError `json:"error"`
}

// JSON escribe v como JSON con el código indicado. Un 204 no lleva cuerpo.
func JSON(w http.ResponseWriter, status int, v any) {
	if status == http.StatusNoContent {
		w.WriteHeader(status)
		return
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

// Error escribe un error con el formato del contrato.
func Error(w http.ResponseWriter, status int, codigo, mensaje string) {
	JSON(w, status, respuestaError{Error: CuerpoError{Codigo: codigo, Mensaje: mensaje}})
}

// ErrorValidacion escribe un 422 `validacion` con el detalle por campo.
func ErrorValidacion(w http.ResponseWriter, campos map[string]string) {
	JSON(w, http.StatusUnprocessableEntity, respuestaError{Error: CuerpoError{
		Codigo:  "validacion",
		Mensaje: "Hay datos que corregir.",
		Campos:  campos,
	}})
}

// ErrorReintento escribe un 429 con `reintentar_en_segundos` y la cabecera Retry-After.
func ErrorReintento(w http.ResponseWriter, codigo, mensaje string, segundos int) {
	if segundos < 1 {
		segundos = 1
	}
	w.Header().Set("Retry-After", strconv.Itoa(segundos))
	JSON(w, http.StatusTooManyRequests, respuestaError{Error: CuerpoError{
		Codigo:               codigo,
		Mensaje:              mensaje,
		ReintentarEnSegundos: &segundos,
	}})
}

// camposReservados son las claves del cuerpo de error que NO se pueden sobrescribir
// con campos propios.
var camposReservados = map[string]bool{"codigo": true, "mensaje": true, "campos": true}

// cuerpoErrorExtra es un error del formato único con campos propios del código
// (`uso`, `existente_id`, `confirmar`…). Se serializa con un orden estable: `codigo`,
// `mensaje` y después los campos propios por orden alfabético.
type cuerpoErrorExtra struct {
	codigo, mensaje string
	extra           map[string]any
}

func (c cuerpoErrorExtra) MarshalJSON() ([]byte, error) {
	var b bytes.Buffer
	b.WriteByte('{')
	escribir := func(clave string, valor any) error {
		k, err := json.Marshal(clave)
		if err != nil {
			return err
		}
		v, err := json.Marshal(valor)
		if err != nil {
			return err
		}
		if b.Len() > 1 {
			b.WriteByte(',')
		}
		b.Write(k)
		b.WriteByte(':')
		b.Write(v)
		return nil
	}
	if err := escribir("codigo", c.codigo); err != nil {
		return nil, err
	}
	if err := escribir("mensaje", c.mensaje); err != nil {
		return nil, err
	}
	claves := make([]string, 0, len(c.extra))
	for k := range c.extra {
		if !camposReservados[k] {
			claves = append(claves, k)
		}
	}
	sort.Strings(claves)
	for _, k := range claves {
		if err := escribir(k, c.extra[k]); err != nil {
			return nil, err
		}
	}
	b.WriteByte('}')
	return b.Bytes(), nil
}

// ErrorConExtra escribe un error con el formato único y campos propios del código en
// el mismo nivel que `codigo` y `mensaje`:
//
//	{ "error": { "codigo": "zona_en_uso", "mensaje": "…", "uso": { "rangos": 2 } } }
//
// Las claves `codigo`, `mensaje` y `campos` están reservadas: si `extra` las trae, se
// ignoran (nunca pisan al código ni al mensaje). Los valores de `extra` no deben
// llevar secretos. Para un 429 usa ErrorReintento y para un 422 ErrorValidacion.
func ErrorConExtra(w http.ResponseWriter, status int, codigo, mensaje string, extra map[string]any) {
	cuerpo := struct {
		Error cuerpoErrorExtra `json:"error"`
	}{cuerpoErrorExtra{codigo: codigo, mensaje: mensaje, extra: extra}}
	// Un valor que no se puede serializar es un error del programador: se responde un
	// 500 genérico completo en vez de un cuerpo vacío o a medias con el código pedido.
	if _, err := json.Marshal(cuerpo); err != nil {
		ErrorInterno(w)
		return
	}
	JSON(w, status, cuerpo)
}

// ErrorEnUso escribe el 409 de «no se puede (desactivar o eliminar) porque algo lo
// usa»: el código `<modulo>_en_uso` y `uso`, el recuento de lo que lo usa por tabla o
// módulo (`{ "productos": 12, "rangos_ip": 2 }`), para que la interfaz explique QUÉ
// lo está usando.
func ErrorEnUso(w http.ResponseWriter, codigo, mensaje string, uso map[string]int64) {
	if uso == nil {
		uso = map[string]int64{}
	}
	ErrorConExtra(w, http.StatusConflict, codigo, mensaje, map[string]any{"uso": uso})
}

// IDDeRuta lee el segmento {id} de la ruta. Solo se aceptan enteros positivos en
// forma canónica (`7`, no `07`, `+7`, `7.0`, `1e3` ni cifras no ASCII) y que quepan en
// la columna (max: MaxIDInt32 para INT, MaxIDInt64 para BIGINT): cualquier otra cosa
// no puede existir y el manejador responde 404 sin leer el cuerpo ni tocar la base.
func IDDeRuta(r *http.Request, max int64) (int64, bool) {
	txt := r.PathValue("id")
	n, err := strconv.ParseInt(txt, 10, 64)
	if err != nil || n < 1 || n > max || strconv.FormatInt(n, 10) != txt {
		return 0, false
	}
	return n, true
}

// Tope de id según el tipo de la columna. auditoria.objetivo_id es INT: un módulo
// con ids BIGINT que audite no admite ids mayores que MaxIDInt32 (ver auditoria).
const (
	MaxIDInt32 int64 = math.MaxInt32
	MaxIDInt64 int64 = math.MaxInt64
)

// Atajos de los errores más comunes.
func NoAutenticado(w http.ResponseWriter) {
	Error(w, http.StatusUnauthorized, "no_autenticado", "Debes iniciar sesión.")
}

func SinPermiso(w http.ResponseWriter) {
	Error(w, http.StatusForbidden, "sin_permiso", "No tienes permiso para hacer esto.")
}

func NoEncontrado(w http.ResponseWriter) {
	Error(w, http.StatusNotFound, "no_encontrado", "No se encontró lo que buscas.")
}

// ErrorInterno nunca expone el detalle: ese va al log del servidor.
func ErrorInterno(w http.ResponseWriter) {
	Error(w, http.StatusInternalServerError, "error_interno", "Ocurrió un error inesperado. Intenta de nuevo.")
}

// DecodeJSON lee el cuerpo como UN valor JSON en dst. Es estricto: exige
// Content-Type application/json, limita el tamaño, rechaza campos desconocidos y
// datos sobrantes. Si algo falla escribe un 400 `solicitud_invalida` y devuelve false.
func DecodeJSON(w http.ResponseWriter, r *http.Request, dst any) bool {
	return DecodeJSONHasta(w, r, dst, MaxCuerpo)
}

// DecodeJSONHasta es DecodeJSON con otro tamaño máximo, para la ruta que recibe imágenes.
func DecodeJSONHasta(w http.ResponseWriter, r *http.Request, dst any, limite int64) bool {
	invalida := func(msg string) bool {
		Error(w, http.StatusBadRequest, "solicitud_invalida", msg)
		return false
	}
	if mt, _, err := mime.ParseMediaType(r.Header.Get("Content-Type")); err != nil || mt != "application/json" {
		return invalida("La petición debe enviarse como JSON (Content-Type: application/json).")
	}
	r.Body = http.MaxBytesReader(w, r.Body, limite)
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		var grande *http.MaxBytesError
		if errors.As(err, &grande) {
			return invalida("El cuerpo de la petición es demasiado grande.")
		}
		return invalida("El cuerpo de la petición no es válido.")
	}
	// No debe haber nada más después del primer valor.
	if _, err := dec.Token(); !errors.Is(err, io.EOF) {
		return invalida("El cuerpo de la petición no es válido.")
	}
	return true
}
