package actualizacion

import (
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"errors"
	"log/slog"
	"slices"
	"time"

	"bingo-web.local/api/internal/auditoria"
	"bingo-web.local/api/internal/auth"
	"bingo-web.local/api/internal/authz"
	"bingo-web.local/api/internal/dbx"
	"bingo-web.local/api/internal/version"
)

const (
	// esperaDeRecogida es cuánto puede estar un pedido sin que el servidor lo recoja.
	esperaDeRecogida = 3 * time.Minute
	// esperaDeSenales es cuánto se espera el primer estado de un pedido ya recogido.
	esperaDeSenales = 15 * time.Minute
)

var resultados = []string{"correcta", "abortada", "revertida", "fallida"}

// Service pide actualizaciones y anota cómo terminan.
type Service struct {
	db        *sql.DB
	buzon     buzon
	log       *slog.Logger
	instalada Instalada
	ahora     func() time.Time
}

// NewService construye el servicio. Con dir vacío solo se puede ver la versión instalada.
func NewService(db *sql.DB, dir string, log *slog.Logger) *Service {
	return &Service{db: db, buzon: buzon{dir}, log: log, ahora: time.Now,
		instalada: Instalada{Version: version.Version, Commit: version.Commit, Fecha: version.Fecha}}
}

// Iniciar anota los resultados aunque nadie mire la pantalla, hasta que ctx termine.
func (s *Service) Iniciar(ctx context.Context, cada time.Duration) {
	go func() {
		reloj := time.NewTicker(cada)
		defer reloj.Stop()
		for {
			if err := s.sincronizar(ctx); err != nil && ctx.Err() == nil {
				s.log.Error("no se pudo anotar la actualización", "error", err)
			}
			select {
			case <-ctx.Done():
				return
			case <-reloj.C:
			}
		}
	}()
}

func exigir(quien auth.Principal) error {
	if !quien.Tiene(authz.PermSistemaActualizar) {
		return ErrSinPermiso
	}
	return nil
}

type abierta struct {
	codigo, desde, hasta string
	inicio               time.Time
}

func (s *Service) abierta(ctx context.Context) (*abierta, error) {
	var a abierta
	err := s.db.QueryRowContext(ctx, sqlAbierta).Scan(&a.codigo, &a.desde, &a.hasta, &a.inicio)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	return &a, err
}

// Ver devuelve la versión instalada, la publicada y cómo va la que esté corriendo.
func (s *Service) Ver(ctx context.Context, quien auth.Principal) (*Vista, error) {
	if err := exigir(quien); err != nil {
		return nil, err
	}
	if err := s.sincronizar(ctx); err != nil {
		return nil, err
	}
	v := &Vista{Instalada: s.instalada, Disponible: s.buzon.disponible()}
	v.Actualizador = v.Disponible != nil
	v.HayNueva = v.Actualizador && comparar(v.Disponible.Version, s.instalada.Version) > 0
	fila, err := s.abierta(ctx)
	if err != nil {
		return nil, err
	}
	e := s.buzon.estado()
	switch {
	case fila != nil:
		v.EnCurso = &EnCurso{Desde: fila.desde, Hasta: fila.hasta, Inicio: fila.inicio.UTC(), Pasos: []Paso{}}
		if e != nil && e.Codigo == fila.codigo && e.Pasos != nil {
			v.EnCurso.Pasos = e.Pasos
		}
	case e != nil && e.EnCurso:
		v.EnCurso = &EnCurso{Desde: e.Desde, Hasta: e.Hasta, Inicio: e.Inicio, Pasos: e.Pasos}
	}
	ultimas, err := s.listar(ctx, 1, 0)
	if err != nil {
		return nil, err
	}
	if len(ultimas) == 1 && ultimas[0].Fin != nil {
		v.Ultima = &ultimas[0]
	}
	return v, nil
}

// Historial devuelve una página de actualizaciones, de la más reciente a la más antigua.
func (s *Service) Historial(ctx context.Context, quien auth.Principal, page, pageSize int) (*dbx.Pagina[Actualizacion], error) {
	if err := exigir(quien); err != nil {
		return nil, err
	}
	var total int64
	if err := s.db.QueryRowContext(ctx, sqlContar).Scan(&total); err != nil {
		return nil, err
	}
	items, err := s.listar(ctx, pageSize, dbx.Desplazamiento(page, pageSize))
	if err != nil {
		return nil, err
	}
	return dbx.NuevaPagina(items, page, pageSize, total), nil
}

func (s *Service) listar(ctx context.Context, limite, desplazamiento int) ([]Actualizacion, error) {
	filas, err := s.db.QueryContext(ctx, sqlListar, limite, desplazamiento)
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	var items []Actualizacion
	for filas.Next() {
		var a Actualizacion
		if err := filas.Scan(&a.ID, &a.Desde, &a.Hasta, &a.PedidoPor, &a.PedidoPorNombre, &a.Origen, &a.Inicio, &a.Fin,
			&a.Resultado, &a.PasoFallido, &a.Mensaje, &a.Respaldo); err != nil {
			return nil, err
		}
		a.Inicio = a.Inicio.UTC()
		if a.Fin != nil {
			fin := a.Fin.UTC()
			a.Fin = &fin
		}
		items = append(items, a)
	}
	return items, filas.Err()
}

// Comprobar pide al servidor que mire si hay una versión nueva; la respuesta llega a disponible.json.
func (s *Service) Comprobar(_ context.Context, quien auth.Principal) error {
	if err := exigir(quien); err != nil {
		return err
	}
	if s.buzon.disponible() == nil {
		return ErrSinActualizador
	}
	return s.dejar(pedidoComprobar, struct{}{})
}

// Pedir deja el pedido de instalar exactamente esa versión, que tiene que ser la publicada.
func (s *Service) Pedir(ctx context.Context, quien auth.Principal, pedida, ip string) error {
	if err := exigir(quien); err != nil {
		return err
	}
	disponible := s.buzon.disponible()
	switch {
	case disponible == nil:
		return ErrSinActualizador
	case !formaVersion.MatchString(pedida):
		return ErrNoDisponible
	case pedida == s.instalada.Version:
		return ErrSinNovedades
	case comparar(pedida, s.instalada.Version) < 0:
		return ErrAnterior
	case pedida != disponible.Version:
		return ErrNoDisponible
	}
	if err := s.sincronizar(ctx); err != nil {
		return err
	}
	if e := s.buzon.estado(); e != nil && e.EnCurso {
		return ErrEnCurso
	}
	azar := make([]byte, 8)
	if _, err := rand.Read(azar); err != nil {
		return err
	}
	codigo := "p-" + hex.EncodeToString(azar)
	err := dbx.ConTx(ctx, s.db, func(tx *sql.Tx) error {
		var id int64
		if err := tx.QueryRowContext(ctx, sqlPedir, codigo, recortar(s.instalada.Version, 40), pedida, quien.UsuarioID).Scan(&id); err != nil {
			return err
		}
		return auditoria.Registrar(ctx, tx, auditoria.Evento{ActorID: quien.UsuarioID, Accion: "actualizacion_pedida",
			ObjetivoTipo: "actualizacion", ObjetivoID: id, IP: ip,
			Detalle: map[string]string{"version_desde": s.instalada.Version, "version_hasta": pedida}})
	})
	if dbx.EsClaveDuplicada(err) {
		return ErrEnCurso
	}
	if err != nil {
		return err
	}
	if err := s.dejar(pedidoActualizar, map[string]string{"codigo": codigo, "version": pedida}); err != nil {
		// La fila ya está confirmada: si no se cerrara, impediría cualquier otra.
		plazo, cancelar := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
		defer cancelar()
		return errors.Join(err, s.abortar(plazo, codigo, "No se pudo avisar al servidor. No se cambió nada."))
	}
	return nil
}

func (s *Service) dejar(nombre string, pedido any) error {
	if err := s.buzon.dejar(nombre, pedido); err != nil {
		s.log.Error("no se pudo dejar el pedido al actualizador", "error", err)
		return ErrSinActualizador
	}
	return nil
}

func (s *Service) abortar(ctx context.Context, codigo, mensaje string) error {
	fin := s.ahora()
	return s.cerrar(ctx, estado{Codigo: codigo, Origen: "panel", Fin: &fin, Resultado: "abortada", PasoFallido: "espera", Mensaje: mensaje})
}

// sincronizar pasa a la base el resultado que dejó el actualizador y cierra los pedidos que nadie atendió. Se puede
// llamar cuantas veces se quiera, también a la vez.
func (s *Service) sincronizar(ctx context.Context) error {
	e := s.buzon.estado()
	if e != nil && !e.EnCurso && e.Fin != nil && slices.Contains(resultados, e.Resultado) {
		if err := s.cerrar(ctx, *e); err != nil {
			return err
		}
	}
	a, err := s.abierta(ctx)
	if err != nil || a == nil || (e != nil && e.Codigo == a.codigo) {
		return err
	}
	espera := s.ahora().Sub(a.inicio)
	if espera < esperaDeRecogida {
		return nil
	}
	retirado, err := s.buzon.retirar(pedidoActualizar)
	if err != nil {
		s.log.Error("no se pudo retirar el pedido sin atender", "error", err)
	}
	if !retirado && espera < esperaDeSenales {
		return nil
	}
	return s.abortar(ctx, a.codigo, "El servidor no atendió el pedido. No se cambió nada.")
}

// cerrar anota el resultado una sola vez, con su auditoría en la misma transacción.
func (s *Service) cerrar(ctx context.Context, e estado) error {
	mensaje, paso, respaldo := recortar(e.Mensaje, 500), recortar(e.PasoFallido, 20), recortar(e.Respaldo, 120)
	return dbx.ConTx(ctx, s.db, func(tx *sql.Tx) error {
		var id int64
		desde, hasta := recortar(e.Desde, 40), recortar(e.Hasta, 40)
		err := tx.QueryRowContext(ctx, sqlCerrar, e.Codigo, e.Fin, e.Resultado, paso, mensaje, respaldo).Scan(&id, &desde, &hasta)
		if errors.Is(err, sql.ErrNoRows) && e.Origen == "comando" {
			err = tx.QueryRowContext(ctx, sqlAnotar, recortar(e.Codigo, 40), desde, hasta, e.Inicio, e.Fin, e.Resultado,
				paso, mensaje, respaldo).Scan(&id)
		}
		if errors.Is(err, sql.ErrNoRows) {
			return nil
		}
		if err != nil {
			return err
		}
		return auditoria.Registrar(ctx, tx, auditoria.Evento{Accion: "actualizacion_terminada", ObjetivoTipo: "actualizacion",
			ObjetivoID: id, Detalle: map[string]string{"version_desde": desde, "version_hasta": hasta, "resultado": e.Resultado}})
	})
}
