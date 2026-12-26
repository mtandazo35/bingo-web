package eventos

import (
	"context"
	"testing"

	"bingo-web.local/api/internal/testsupport"
)

func TestCrearPlantillas(t *testing.T) {
	ctx := context.Background()
	s := NewService(testsupport.NuevaBD(t))
	n, err := s.CrearPlantillas(ctx)
	if err != nil || n != 6 {
		t.Fatalf("creó %d: %v", n, err)
	}
	lista, err := s.Listar(ctx, false, "", 1, 20)
	if err != nil || len(lista.Items) != 6 || lista.Items[0].Titulo != "Gran Bingo Solidario" {
		t.Fatalf("lista inesperada: %+v, %v", lista, err)
	}
	for _, e := range lista.Items {
		if e.Fecha != "" || e.Organizador != "" || e.Hojas != 0 {
			t.Errorf("%s no debe traer datos propios ni hojas", e.Titulo)
		}
		if _, err := s.Generar(ctx, Actor{}, e.ID, 3); err != nil {
			t.Errorf("%s no genera hojas: %v", e.Titulo, err)
		}
	}
	// Repetir solo repone lo que falta y no toca lo que ya hay.
	if n, err := s.CrearPlantillas(ctx); err != nil || n != 0 {
		t.Fatalf("repetir creó %d: %v", n, err)
	}
	if err := s.Eliminar(ctx, Actor{}, lista.Items[2].ID); err != nil {
		t.Fatal(err)
	}
	if n, err := s.CrearPlantillas(ctx); err != nil || n != 1 {
		t.Fatalf("reponer creó %d: %v", n, err)
	}
	if e, err := s.Leer(ctx, lista.Items[0].ID); err != nil || e.Hojas != 3 {
		t.Fatalf("cambió un bingo que ya estaba: %+v, %v", e, err)
	}
}
