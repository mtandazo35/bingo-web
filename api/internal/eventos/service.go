package eventos

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"slices"

	"bingo-web.local/api/internal/auditoria"
	"bingo-web.local/api/internal/dbx"
)

const objetivo = "evento"

// Service contiene las reglas de negocio de los eventos. El permiso lo exige cada ruta (handler.go).
type Service struct{ db *sql.DB }

// NewService construye el servicio.
func NewService(db *sql.DB) *Service { return &Service{db: db} }

type fila interface{ Scan(...any) error }

func escanear(f fila) (Evento, error) {
	var e Evento
	var premios, figuras, encabezado, imagenes []byte
	err := f.Scan(&e.ID, &e.Titulo, &e.Subtitulo, &e.Organizador, &e.Lugar, &e.Fecha, &e.Hora, &e.Valor, &e.Nota,
		&e.Centro, &premios, &e.Color, &e.TablasPorHoja, &figuras, &e.NumeroInicial, &e.NumerosIguales, &encabezado,
		&imagenes, &e.Archivado,
		&e.Hojas, &e.UltimoNumero, &e.CreadoEn, &e.ActualizadoEn)
	if errors.Is(err, sql.ErrNoRows) {
		return e, ErrNoExiste
	}
	if err != nil {
		return e, err
	}
	return e, errors.Join(json.Unmarshal(premios, &e.Premios), json.Unmarshal(figuras, &e.Figuras),
		json.Unmarshal(encabezado, &e.Encabezado), json.Unmarshal(imagenes, &e.Imagenes))
}

// Leer devuelve un evento.
func (s *Service) Leer(ctx context.Context, id int64) (Evento, error) {
	return escanear(s.db.QueryRowContext(ctx, sqlLeer, id))
}

// Listar devuelve una página de eventos, del más nuevo al más viejo.
func (s *Service) Listar(ctx context.Context, archivados bool, q string, page, pageSize int) (*dbx.Pagina[Evento], error) {
	patron := "%" + dbx.EscaparLike(q) + "%"
	var total int64
	if err := s.db.QueryRowContext(ctx, sqlContar, archivados, patron).Scan(&total); err != nil {
		return nil, err
	}
	filas, err := s.db.QueryContext(ctx, sqlListar, archivados, patron, pageSize, dbx.Desplazamiento(page, pageSize))
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	var items []Evento
	for filas.Next() {
		e, err := escanear(filas)
		if err != nil {
			return nil, err
		}
		items = append(items, e)
	}
	if err := filas.Err(); err != nil {
		return nil, err
	}
	return dbx.NuevaPagina(items, page, pageSize, total), nil
}

func (s *Service) auditar(ctx context.Context, tx *sql.Tx, a Actor, accion string, id int64, detalle any) error {
	return auditoria.Registrar(ctx, tx, auditoria.Evento{
		ActorID: a.ID, IP: a.IP, Accion: accion, ObjetivoTipo: objetivo, ObjetivoID: id, Detalle: detalle,
	})
}

// cambiar ejecuta fn con la fila del evento bloqueada y devuelve el evento resultante.
func (s *Service) cambiar(ctx context.Context, id int64, fn func(*sql.Tx, Evento) error) (Evento, error) {
	var final Evento
	err := dbx.ConTx(ctx, s.db, func(tx *sql.Tx) error {
		var x int64
		if err := tx.QueryRowContext(ctx, sqlBloquear, id).Scan(&x); errors.Is(err, sql.ErrNoRows) {
			return ErrNoExiste
		} else if err != nil {
			return err
		}
		actual, err := escanear(tx.QueryRowContext(ctx, sqlLeer, id))
		if err != nil {
			return err
		}
		if err := fn(tx, actual); err != nil {
			return err
		}
		final, err = escanear(tx.QueryRowContext(ctx, sqlLeer, id))
		return err
	})
	return final, err
}

func insertar(ctx context.Context, tx *sql.Tx, in Entrada) (int64, error) {
	var id int64
	err := tx.QueryRowContext(ctx, sqlInsertar, in.Titulo, in.Subtitulo, in.Organizador, in.Lugar, in.Fecha, in.Hora,
		in.Valor, in.Nota, in.Centro, in.Premios, in.Color, in.TablasPorHoja, in.Figuras, in.NumeroInicial,
		in.NumerosIguales, string(jsonDe(in.Encabezado))).Scan(&id)
	return id, err
}

// Crear guarda un evento nuevo.
func (s *Service) Crear(ctx context.Context, a Actor, in Entrada) (Evento, error) {
	if err := in.validar(); err != nil {
		return Evento{}, err
	}
	var e Evento
	err := dbx.ConTx(ctx, s.db, func(tx *sql.Tx) error {
		id, err := insertar(ctx, tx, in)
		if err != nil {
			return err
		}
		if _, err := guardarImagenes(ctx, tx, id, nil, in.Imagenes); err != nil {
			return err
		}
		if err := s.auditar(ctx, tx, a, "evento_creado", id, map[string]any{"titulo": in.Titulo}); err != nil {
			return err
		}
		e, err = escanear(tx.QueryRowContext(ctx, sqlLeer, id))
		return err
	})
	return e, err
}

func entradaDe(e Evento) Entrada {
	return Entrada{Titulo: e.Titulo, Subtitulo: e.Subtitulo, Organizador: e.Organizador, Lugar: e.Lugar, Fecha: e.Fecha,
		Hora: e.Hora, Valor: e.Valor, Nota: e.Nota, Centro: e.Centro, Premios: e.Premios, Color: e.Color,
		TablasPorHoja: e.TablasPorHoja, Figuras: e.Figuras, NumeroInicial: e.NumeroInicial,
		NumerosIguales: e.NumerosIguales, Encabezado: &e.Encabezado, Imagenes: entradasDe(e.Imagenes)}
}

// Editar cambia un evento. Con hojas generadas solo se cambian los textos: la forma de las tablas ya está impresa.
func (s *Service) Editar(ctx context.Context, a Actor, id int64, in Entrada) (Evento, error) {
	if err := in.validar(); err != nil {
		return Evento{}, err
	}
	return s.cambiar(ctx, id, func(tx *sql.Tx, e Evento) error {
		if e.Archivado {
			return ErrArchivado
		}
		if e.Hojas > 0 && (in.TablasPorHoja != e.TablasPorHoja || in.NumeroInicial != e.NumeroInicial ||
			in.NumerosIguales != e.NumerosIguales || !slices.Equal(in.Figuras, e.Figuras)) {
			return ErrConHojas
		}
		// Las imágenes pasan a la auditoría sin su contenido: solo cuál y dónde.
		imagenes, err := guardarImagenes(ctx, tx, id, e.Imagenes, in.Imagenes)
		if err != nil {
			return err
		}
		in.Imagenes = imagenes
		antes, err := json.Marshal(entradaDe(e))
		if err != nil {
			return err
		}
		despues, err := json.Marshal(in)
		if err != nil {
			return err
		}
		if bytes.Equal(antes, despues) {
			return nil
		}
		if _, err := tx.ExecContext(ctx, sqlActualizar, id, in.Titulo, in.Subtitulo, in.Organizador, in.Lugar, in.Fecha,
			in.Hora, in.Valor, in.Nota, in.Centro, in.Premios, in.Color, in.TablasPorHoja, in.Figuras,
			in.NumeroInicial, in.NumerosIguales, string(jsonDe(in.Encabezado))); err != nil {
			return err
		}
		return s.auditar(ctx, tx, a, "evento_editado", id,
			auditoria.Cambio{Antes: json.RawMessage(antes), Despues: json.RawMessage(despues)})
	})
}

// Duplicar crea un evento nuevo con la misma configuración e imágenes, sin hojas ni fecha.
func (s *Service) Duplicar(ctx context.Context, a Actor, id int64) (Evento, error) {
	var nuevo Evento
	err := dbx.ConTx(ctx, s.db, func(tx *sql.Tx) error {
		e, err := escanear(tx.QueryRowContext(ctx, sqlLeer, id))
		if err != nil {
			return err
		}
		in := entradaDe(e)
		in.Fecha = ""
		nid, err := insertar(ctx, tx, in)
		if err != nil {
			return err
		}
		if _, err := tx.ExecContext(ctx, sqlCopiarImagenes, nid, id); err != nil {
			return err
		}
		if err := s.auditar(ctx, tx, a, "evento_duplicado", nid, map[string]any{"origen": id}); err != nil {
			return err
		}
		nuevo, err = escanear(tx.QueryRowContext(ctx, sqlLeer, nid))
		return err
	})
	return nuevo, err
}

// exigirSinPartida se llama con la fila del evento bloqueada, como toda escritura del juego.
func exigirSinPartida(ctx context.Context, tx *sql.Tx, id int64) error {
	var enJuego bool
	if err := tx.QueryRowContext(ctx, sqlEnJuego, id).Scan(&enJuego); err != nil {
		return err
	}
	if enJuego {
		return ErrEnJuego
	}
	return nil
}

// Archivar archiva o restaura un evento; repetirlo no cambia nada.
func (s *Service) Archivar(ctx context.Context, a Actor, id int64, archivar bool) (Evento, error) {
	return s.cambiar(ctx, id, func(tx *sql.Tx, e Evento) error {
		if e.Archivado == archivar {
			return nil
		}
		if err := exigirSinPartida(ctx, tx, id); err != nil {
			return err
		}
		if _, err := tx.ExecContext(ctx, sqlArchivar, id, archivar); err != nil {
			return err
		}
		accion := "evento_restaurado"
		if archivar {
			accion = "evento_archivado"
		}
		return s.auditar(ctx, tx, a, accion, id, nil)
	})
}

// Eliminar borra un evento con todas sus hojas y partidas, salvo que se esté jugando.
func (s *Service) Eliminar(ctx context.Context, a Actor, id int64) error {
	return dbx.ConTx(ctx, s.db, func(tx *sql.Tx) error {
		var x int64
		if err := tx.QueryRowContext(ctx, sqlBloquear, id).Scan(&x); errors.Is(err, sql.ErrNoRows) {
			return ErrNoExiste
		} else if err != nil {
			return err
		}
		e, err := escanear(tx.QueryRowContext(ctx, sqlLeer, id))
		if err != nil {
			return err
		}
		if err := exigirSinPartida(ctx, tx, id); err != nil {
			return err
		}
		if _, err := tx.ExecContext(ctx, sqlEliminar, id); err != nil {
			return err
		}
		return s.auditar(ctx, tx, a, "evento_eliminado", id, map[string]any{"titulo": e.Titulo, "hojas": e.Hojas})
	})
}

// Generar añade hojas nuevas al evento, numeradas a continuación de la última.
func (s *Service) Generar(ctx context.Context, a Actor, id int64, cantidad int) (Evento, error) {
	if cantidad < 1 || cantidad > MaxHojasPorPedido {
		return Evento{}, &ErrValidacion{Campos: map[string]string{"cantidad": "Debe estar entre 1 y 2000."}}
	}
	azar, err := nuevoAzar()
	if err != nil {
		return Evento{}, err
	}
	return s.cambiar(ctx, id, func(tx *sql.Tx, e Evento) error {
		if e.Archivado {
			return ErrArchivado
		}
		if err := exigirSinPartida(ctx, tx, id); err != nil {
			return err
		}
		if e.Hojas+cantidad > MaxHojasPorEvento {
			return &ErrValidacion{Campos: map[string]string{"cantidad": "Un evento admite hasta 10000 hojas."}}
		}
		if !cabenHojas(e.Figuras, e.NumerosIguales, e.Hojas+cantidad) {
			return ErrFiguraInsuficiente
		}
		usadas, codigos, err := usados(ctx, tx, id)
		if err != nil {
			return err
		}
		desde := max(e.NumeroInicial, e.UltimoNumero+1)
		total := cantidad * len(e.Figuras)
		numeros, claves := make([]int32, 0, cantidad), make([]string, 0, cantidad)
		hojas, posiciones := make([]int32, 0, total), make([]int16, 0, total)
		cartones, huellas := make([][]byte, 0, total), make([][]byte, 0, total)
		repetidas := make([]bool, 0, total)
		for n := desde; n < desde+cantidad; n++ {
			numeros = append(numeros, int32(n))
			claves = append(claves, generarCodigo(azar, codigos))
			for i, t := range generarHoja(azar, e.Figuras, e.NumerosIguales, usadas) {
				hojas, posiciones = append(hojas, int32(n)), append(posiciones, int16(i+1))
				cartones, huellas = append(cartones, t.numeros[:]), append(huellas, t.huella[:])
				repetidas = append(repetidas, t.repetida)
			}
		}
		if _, err := tx.ExecContext(ctx, sqlInsertarHojas, id, numeros, claves); err != nil {
			return err
		}
		if _, err := tx.ExecContext(ctx, sqlInsertarCartones, id, hojas, posiciones, cartones, huellas, repetidas); err != nil {
			return err
		}
		return s.auditar(ctx, tx, a, "hojas_generadas", id,
			map[string]any{"desde": desde, "hasta": desde + cantidad - 1})
	})
}

// usados lee las huellas y los códigos que ya tiene el evento.
func usados(ctx context.Context, tx *sql.Tx, id int64) (map[Carton]bool, map[string]bool, error) {
	huellas, codigos := map[Carton]bool{}, map[string]bool{}
	filas, err := tx.QueryContext(ctx, sqlHuellas, id)
	if err != nil {
		return nil, nil, err
	}
	defer filas.Close()
	for filas.Next() {
		var b []byte
		if err := filas.Scan(&b); err != nil {
			return nil, nil, err
		}
		huellas[Carton(b)] = true
	}
	if err := filas.Err(); err != nil {
		return nil, nil, err
	}
	filas2, err := tx.QueryContext(ctx, sqlCodigos, id)
	if err != nil {
		return nil, nil, err
	}
	defer filas2.Close()
	for filas2.Next() {
		var c string
		if err := filas2.Scan(&c); err != nil {
			return nil, nil, err
		}
		codigos[c] = true
	}
	return huellas, codigos, filas2.Err()
}

// Hojas devuelve las hojas del rango, en orden.
func (s *Service) Hojas(ctx context.Context, id int64, desde, hasta int) ([]Hoja, error) {
	filas, err := s.db.QueryContext(ctx, sqlLeerHojas, id, desde, hasta)
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	var hojas []Hoja
	for filas.Next() {
		var numero int
		var codigo string
		var b []byte
		if err := filas.Scan(&numero, &codigo, &b); err != nil {
			return nil, err
		}
		if n := len(hojas); n == 0 || hojas[n-1].Numero != numero {
			hojas = append(hojas, Hoja{Numero: numero, Codigo: codigo})
		}
		ultima := &hojas[len(hojas)-1]
		ultima.Cartones = append(ultima.Cartones, enteros(Carton(b)))
	}
	return hojas, filas.Err()
}

func enteros(c Carton) []int {
	n := make([]int, Casillas)
	for i, v := range c {
		n[i] = int(v)
	}
	return n
}

// Muestra devuelve una hoja inventada, que no se guarda, para probar la impresión.
func Muestra(e Evento) (Hoja, error) {
	azar, err := nuevoAzar()
	if err != nil {
		return Hoja{}, err
	}
	h := Hoja{Codigo: "MUESTRA"}
	for _, t := range generarHoja(azar, e.Figuras, e.NumerosIguales, map[Carton]bool{}) {
		h.Cartones = append(h.Cartones, enteros(t.numeros))
	}
	return h, nil
}
