package auth

import (
	"context"
	"errors"
	"time"
)

// Carga controlada de bcrypt según la sección 4 de docs/modulos/usuarios.md.
const (
	// FactorColaBcrypt limita la cola a este múltiplo de la capacidad del semáforo.
	FactorColaBcrypt = 4
	// PlazoEsperaBcrypt limita cuánto se espera por un hueco de bcrypt.
	PlazoEsperaBcrypt = 3 * time.Second
	// ReintentoServidorOcupado indica los segundos recomendados antes de reintentar.
	ReintentoServidorOcupado = 3
)

// ErrServidorOcupado indica que la cola o el plazo de espera se agotó.
var ErrServidorOcupado = errors.New("servidor ocupado")

// capacidadCola devuelve el máximo de peticiones que pueden esperar un hueco.
func (s *Service) capacidadCola() int64 {
	return int64(s.factorCola) * int64(cap(s.bcryptSem))
}

// colaLlena indica si el semáforo está ocupado y la cola alcanzó su límite.
func (s *Service) colaLlena() bool {
	return len(s.bcryptSem) == cap(s.bcryptSem) && s.esperando.Load() >= s.capacidadCola()
}

// adquirirBcrypt toma un hueco o espera hasta el plazo, cancelación o cola llena.
func (s *Service) adquirirBcrypt(ctx context.Context) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	select {
	case s.bcryptSem <- struct{}{}:
		return nil
	default:
	}
	if s.esperando.Add(1) > s.capacidadCola() {
		s.esperando.Add(-1)
		return ErrServidorOcupado
	}
	defer s.esperando.Add(-1)
	if s.alEsperarHueco != nil {
		s.alEsperarHueco()
	}
	plazo := time.NewTimer(s.plazoHueco)
	defer plazo.Stop()
	select {
	case s.bcryptSem <- struct{}{}:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	case <-plazo.C:
		return ErrServidorOcupado
	}
}

// soltarBcrypt libera un hueco adquirido previamente.
func (s *Service) soltarBcrypt() { <-s.bcryptSem }
