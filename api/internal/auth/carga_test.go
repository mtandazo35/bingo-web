package auth

import (
	"context"
	"errors"
	"testing"
	"time"
)

func TestAdquirirBcryptAcotaLaCola(t *testing.T) {
	esperando := make(chan struct{})
	s := &Service{
		bcryptSem:      make(chan struct{}, 1),
		factorCola:     1,
		plazoHueco:     time.Second,
		alEsperarHueco: func() { close(esperando) },
	}
	if err := s.adquirirBcrypt(context.Background()); err != nil {
		t.Fatal(err)
	}
	resultado := make(chan error, 1)
	go func() { resultado <- s.adquirirBcrypt(context.Background()) }()
	<-esperando
	if err := s.adquirirBcrypt(context.Background()); !errors.Is(err, ErrServidorOcupado) {
		t.Fatalf("tercera adquisición = %v, esperado ErrServidorOcupado", err)
	}
	s.soltarBcrypt()
	if err := <-resultado; err != nil {
		t.Fatalf("la petición en cola no entró: %v", err)
	}
	s.soltarBcrypt()
}

func TestAdquirirBcryptVencePlazo(t *testing.T) {
	s := &Service{bcryptSem: make(chan struct{}, 1), factorCola: 1, plazoHueco: 50 * time.Millisecond}
	s.bcryptSem <- struct{}{}
	if err := s.adquirirBcrypt(context.Background()); !errors.Is(err, ErrServidorOcupado) {
		t.Fatalf("adquirirBcrypt = %v, esperado ErrServidorOcupado", err)
	}
}

func TestAdquirirBcryptRespetaCancelacion(t *testing.T) {
	ctx, cancelar := context.WithCancel(context.Background())
	s := &Service{
		bcryptSem:      make(chan struct{}, 1),
		factorCola:     1,
		plazoHueco:     time.Second,
		alEsperarHueco: cancelar,
	}
	s.bcryptSem <- struct{}{}
	err := s.adquirirBcrypt(ctx)
	if !errors.Is(err, context.Canceled) {
		t.Fatalf("adquirirBcrypt = %v, esperado context.Canceled", err)
	}
	if got := s.esperando.Load(); got != 0 {
		t.Fatalf("esperando = %d, esperado 0", got)
	}
}
