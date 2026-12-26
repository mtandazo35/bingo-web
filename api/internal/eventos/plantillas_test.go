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
	// Con cualquier bingo ya creado no se añade nada: repetir el instalador no ensucia una base en uso.
	for _, e := range lista.Items[1:] {
		if err := s.Eliminar(ctx, Actor{}, e.ID); err != nil {
			t.Fatal(err)
		}
	}
	if n, err := s.CrearPlantillas(ctx); err != nil || n != 0 {
		t.Fatalf("repetir creó %d: %v", n, err)
	}
}
