package juego

import (
	"cmp"
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/json"
	"errors"
	"math/big"
	"slices"

	"bingo-web.local/api/internal/auditoria"
	"bingo-web.local/api/internal/dbx"
)

// Service contiene las reglas del juego. El permiso lo exige cada ruta (handler.go).
type Service struct{ db *sql.DB }

// NewService construye el servicio.
func NewService(db *sql.DB) *Service { return &Service{db: db} }

func auditar(ctx context.Context, tx *sql.Tx, a Actor, accion string, evento int64, detalle map[string]any) error {
	return auditoria.Registrar(ctx, tx, auditoria.Evento{
		ActorID: a.ID, IP: a.IP, Accion: accion, ObjetivoTipo: "evento", ObjetivoID: evento, Detalle: detalle,
	})
}

func leerEstado(ctx context.Context, q dbx.Consultador, id int64) (Estado, error) {
	e := Estado{Anteriores: []Partida{}}
	var figuras []byte
	err := q.QueryRowContext(ctx, sqlEvento, id).Scan(&e.Evento.ID, &e.Evento.Titulo, &e.Evento.Subtitulo, &e.Evento.Color,
		&e.Evento.TablasPorHoja, &figuras, &e.Evento.Archivado, &e.Evento.Hojas,
		&e.Evento.PrimeraHoja, &e.Evento.UltimaHoja)
	if errors.Is(err, sql.ErrNoRows) {
		return e, ErrNoExiste
	}
	if err != nil {
		return e, err
	}
	if err := json.Unmarshal(figuras, &e.Evento.Figuras); err != nil {
		return e, err
	}
	filas, err := q.QueryContext(ctx, sqlPartidas, id, maxAnteriores+1)
	if err != nil {
		return e, err
	}
	defer filas.Close()
	for filas.Next() {
		var p Partida
		var tablas, bolas, ganadores []byte
		if err := filas.Scan(&p.ID, &p.Numero, &tablas, &p.HojaDesde, &p.HojaHasta, &bolas, &p.Abierta, &p.CreadaEn, &p.CerradaEn, &ganadores); err != nil {
			return e, err
		}
		if err := errors.Join(json.Unmarshal(tablas, &p.Tablas), json.Unmarshal(bolas, &p.Bolas), json.Unmarshal(ganadores, &p.Ganadores)); err != nil {
			return e, err
		}
		if e.Partida == nil {
			e.Partida = &p
		} else {
			e.Anteriores = append(e.Anteriores, p)
		}
	}
	return e, filas.Err()
}

// Estado devuelve el bingo con su última partida y las anteriores.
func (s *Service) Estado(ctx context.Context, id int64) (Estado, error) {
	return leerEstado(ctx, s.db, id)
}

// cambiar ejecuta fn con el evento bloqueado y devuelve el estado resultante.
func (s *Service) cambiar(ctx context.Context, id int64, fn func(*sql.Tx, Estado) error) (Estado, error) {
	var final Estado
	err := dbx.ConTx(ctx, s.db, func(tx *sql.Tx) error {
		var x int64
		if err := tx.QueryRowContext(ctx, sqlBloquear, id).Scan(&x); errors.Is(err, sql.ErrNoRows) {
			return ErrNoExiste
		} else if err != nil {
			return err
		}
		e, err := leerEstado(ctx, tx, id)
		if err != nil {
			return err
		}
		if e.Evento.Archivado {
			return ErrArchivado
		}
		if err := fn(tx, e); err != nil {
			return err
		}
		final, err = leerEstado(ctx, tx, id)
		return err
	})
	return final, err
}

// enPartida es cambiar para lo que exige que la partida que se ve en pantalla siga siendo la última y esté abierta.
func (s *Service) enPartida(ctx context.Context, id, partida int64, fn func(*sql.Tx, Partida) error) (Estado, error) {
	return s.cambiar(ctx, id, func(tx *sql.Tx, e Estado) error {
		if e.Partida == nil || e.Partida.ID != partida {
			return ErrCambio
		}
		if !e.Partida.Abierta {
			return ErrCerrada
		}
		return fn(tx, *e.Partida)
	})
}

// Abrir empieza una partida con las tablas elegidas y las hojas de desde a hasta (0 y 0 = todas).
func (s *Service) Abrir(ctx context.Context, a Actor, id int64, tablas []int, desde, hasta int) (Estado, error) {
	tablas = slices.Clone(tablas)
	slices.Sort(tablas)
	tablas = slices.Compact(tablas)
	return s.cambiar(ctx, id, func(tx *sql.Tx, e Estado) error {
		if len(tablas) == 0 || tablas[0] < 1 || tablas[len(tablas)-1] > e.Evento.TablasPorHoja {
			return ErrInvalido
		}
		if e.Evento.Hojas == 0 {
			return ErrSinHojas
		}
		if desde == 0 && hasta == 0 {
			desde, hasta = e.Evento.PrimeraHoja, e.Evento.UltimaHoja
		}
		if desde < e.Evento.PrimeraHoja || hasta > e.Evento.UltimaHoja || desde > hasta {
			return ErrRango
		}
		if e.Partida != nil && e.Partida.Abierta {
			return ErrAbierta
		}
		if _, err := tx.ExecContext(ctx, sqlAbrir, id, tablas, desde, hasta); err != nil {
			return err
		}
		numero := 1
		if e.Partida != nil {
			numero = e.Partida.Numero + 1
		}
		return auditar(ctx, tx, a, "partida_iniciada", id,
			map[string]any{"partida": numero, "tablas": tablas, "desde": desde, "hasta": hasta})
	})
}

// Cantar añade un número; 0 lo saca al azar entre los que faltan. cantadas es cuántos veía quien lo pide: si ya hay
// más, otra persona se adelantó (o fue un doble clic) y no se canta nada. Las bolas quedan en la partida; a la
// auditoría pasan todas juntas al cerrarla.
func (s *Service) Cantar(ctx context.Context, id, partida int64, numero, cantadas int) (Estado, error) {
	if numero < 0 || numero > MaxBola {
		return Estado{}, ErrInvalido
	}
	return s.enPartida(ctx, id, partida, func(tx *sql.Tx, p Partida) error {
		if len(p.Bolas) != cantadas {
			return ErrCambio
		}
		if len(p.Bolas) == MaxBola {
			return ErrSinBolas
		}
		if slices.Contains(p.Bolas, numero) {
			return ErrRepetida
		}
		n := numero
		if n == 0 {
			var err error
			if n, err = sacar(p.Bolas); err != nil {
				return err
			}
		}
		_, err := tx.ExecContext(ctx, sqlPonerBola, partida, n)
		return err
	})
}

// sacar elige con azar criptográfico uno de los números que no han salido.
func sacar(bolas []int) (int, error) {
	var quedan []int
	for n := 1; n <= MaxBola; n++ {
		if !slices.Contains(bolas, n) {
			quedan = append(quedan, n)
		}
	}
	i, err := rand.Int(rand.Reader, big.NewInt(int64(len(quedan))))
	if err != nil {
		return 0, err
	}
	return quedan[i.Int64()], nil
}

// Anular quita el último número cantado (se marcó otro por error).
func (s *Service) Anular(ctx context.Context, a Actor, id, partida int64, cantadas int) (Estado, error) {
	return s.enPartida(ctx, id, partida, func(tx *sql.Tx, p Partida) error {
		switch {
		case len(p.Bolas) != cantadas:
			return ErrCambio
		case len(p.Bolas) == 0:
			return ErrSinBolas
		case len(p.Ganadores) > 0:
			return ErrConGanadores
		}
		if _, err := tx.ExecContext(ctx, sqlQuitarBola, partida); err != nil {
			return err
		}
		return auditar(ctx, tx, a, "bola_anulada", id,
			map[string]any{"partida": p.Numero, "bola": p.Bolas[len(p.Bolas)-1], "cantadas": len(p.Bolas)})
	})
}

// Cerrar termina la partida y deja en la auditoría la serie completa y los ganadores.
func (s *Service) Cerrar(ctx context.Context, a Actor, id, partida int64) (Estado, error) {
	return s.enPartida(ctx, id, partida, func(tx *sql.Tx, p Partida) error {
		if _, err := tx.ExecContext(ctx, sqlCerrar, partida); err != nil {
			return err
		}
		hojas := []int{}
		for _, g := range p.Ganadores {
			hojas = append(hojas, g.Hoja)
		}
		return auditar(ctx, tx, a, "partida_cerrada", id,
			map[string]any{"partida": p.Numero, "tablas": p.Tablas, "bolas": p.Bolas, "ganadoras": hojas})
	})
}

// Reabrir continúa la última partida, cerrada por error.
func (s *Service) Reabrir(ctx context.Context, a Actor, id, partida int64) (Estado, error) {
	return s.cambiar(ctx, id, func(tx *sql.Tx, e Estado) error {
		if e.Partida == nil || e.Partida.ID != partida {
			return ErrCambio
		}
		if e.Partida.Abierta {
			return nil
		}
		if _, err := tx.ExecContext(ctx, sqlReabrir, partida); err != nil {
			return err
		}
		return auditar(ctx, tx, a, "partida_reabierta", id, map[string]any{"partida": e.Partida.Numero})
	})
}

// orden dice en qué bola salió cada número (0 = no ha salido).
type orden [MaxBola + 1]int

func ordenDe(p *Partida) orden {
	var o orden
	if p != nil {
		for i, n := range p.Bolas {
			o[n] = i + 1
		}
	}
	return o
}

// revisar devuelve los números que le faltan a un cartón y, si no le falta ninguno, la bola que lo completó.
func (o *orden) revisar(numeros []byte) (faltan []int, bola int) {
	faltan = []int{}
	for _, n := range numeros {
		if n == 0 {
			continue
		}
		if o[n] == 0 {
			faltan = append(faltan, int(n))
		}
		bola = max(bola, o[n])
	}
	if len(faltan) > 0 {
		return faltan, 0
	}
	return faltan, bola
}

// Completos busca en las hojas de la partida los cartones que ya completaron la figura en juego.
func (s *Service) Completos(ctx context.Context, id int64) (Completos, error) {
	c := Completos{Hojas: []Ganador{}}
	e, err := s.Estado(ctx, id)
	if err != nil || e.Partida == nil {
		return c, err
	}
	o := ordenDe(e.Partida)
	filas, err := s.db.QueryContext(ctx, sqlCartones, id, e.Partida.Tablas, e.Partida.HojaDesde, e.Partida.HojaHasta)
	if err != nil {
		return c, err
	}
	defer filas.Close()
	for filas.Next() {
		var g Ganador
		var numeros []byte
		if err := filas.Scan(&g.Hoja, &g.Tabla, &numeros); err != nil {
			return c, err
		}
		faltan, bola := o.revisar(numeros)
		if c.Cercanos == 0 || len(faltan) < c.Faltan {
			c.Faltan, c.Cercanos = len(faltan), 0
		}
		if len(faltan) == c.Faltan {
			c.Cercanos++
		}
		switch len(faltan) {
		case 0:
			g.Bola = bola
			c.Hojas = append(c.Hojas, g)
		case 1:
			c.AUno++
		}
	}
	if err := filas.Err(); err != nil {
		return c, err
	}
	slices.SortFunc(c.Hojas, func(a, b Ganador) int {
		return cmp.Or(a.Bola-b.Bola, a.Hoja-b.Hoja, a.Tabla-b.Tabla)
	})
	c.Total = len(c.Hojas)
	c.Hojas = c.Hojas[:min(c.Total, maxCompletos)]
	return c, nil
}

func comprobar(ctx context.Context, q dbx.Consultador, id int64, p *Partida, codigo string, numero int) (Comprobacion, error) {
	c := Comprobacion{Tablas: []Tabla{}}
	o := ordenDe(p)
	filas, err := q.QueryContext(ctx, sqlHoja, id, codigo, numero)
	if err != nil {
		return c, err
	}
	defer filas.Close()
	for filas.Next() {
		var t Tabla
		var numeros []byte
		if err := filas.Scan(&c.Hoja, &c.Codigo, &t.Tabla, &numeros); err != nil {
			return c, err
		}
		// Sin partida se enseña la hoja entera; con ella, solo las tablas que se juegan.
		if p != nil && !slices.Contains(p.Tablas, t.Tabla) {
			continue
		}
		for _, n := range numeros {
			t.Numeros = append(t.Numeros, int(n))
		}
		t.Faltan, t.Bola = o.revisar(numeros)
		t.Ganador = p != nil && slices.ContainsFunc(p.Ganadores, func(g Ganador) bool { return g.Hoja == c.Hoja && g.Tabla == t.Tabla })
		c.Tablas = append(c.Tablas, t)
	}
	if err := filas.Err(); err != nil {
		return c, err
	}
	if c.Hoja == 0 {
		return c, ErrNoExiste
	}
	c.EnJuego = p != nil && c.Hoja >= p.HojaDesde && c.Hoja <= p.HojaHasta
	return c, nil
}

// Comprobar busca una hoja por su código impreso (o, si va vacío, por su número) y dice qué le falta en la última partida.
func (s *Service) Comprobar(ctx context.Context, id int64, codigo string, numero int) (Comprobacion, error) {
	e, err := s.Estado(ctx, id)
	if err != nil {
		return Comprobacion{}, err
	}
	return comprobar(ctx, s.db, id, e.Partida, codigo, numero)
}

// Premiar anota un cartón ganador, por el código de su hoja o, si va vacío, por su número; desde ese momento lo ve el
// público. Lo vuelve a comprobar aquí: nunca se fía de lo que diga la pantalla.
func (s *Service) Premiar(ctx context.Context, a Actor, id, partida int64, codigo string, hoja, tabla int) (Estado, error) {
	return s.enPartida(ctx, id, partida, func(tx *sql.Tx, p Partida) error {
		c, err := comprobar(ctx, tx, id, &p, codigo, hoja)
		if err != nil {
			return err
		}
		i := slices.IndexFunc(c.Tablas, func(t Tabla) bool { return t.Tabla == tabla })
		if !c.EnJuego || i < 0 || c.Tablas[i].Bola == 0 {
			return ErrIncompleto
		}
		if c.Tablas[i].Ganador {
			return nil
		}
		if _, err := tx.ExecContext(ctx, sqlPonerGana, partida, c.Hoja, tabla, c.Tablas[i].Bola); err != nil {
			return err
		}
		return auditar(ctx, tx, a, "ganador_anotado", id,
			map[string]any{"partida": p.Numero, "hoja": c.Hoja, "tabla": tabla, "cantadas": c.Tablas[i].Bola})
	})
}

// QuitarPremio borra un ganador anotado por error.
func (s *Service) QuitarPremio(ctx context.Context, a Actor, id, partida int64, hoja, tabla int) (Estado, error) {
	return s.enPartida(ctx, id, partida, func(tx *sql.Tx, p Partida) error {
		r, err := tx.ExecContext(ctx, sqlQuitarGana, partida, hoja, tabla)
		if err != nil {
			return err
		}
		if n, err := r.RowsAffected(); err != nil || n == 0 {
			return err
		}
		return auditar(ctx, tx, a, "ganador_quitado", id, map[string]any{"partida": p.Numero, "hoja": hoja, "tabla": tabla})
	})
}
