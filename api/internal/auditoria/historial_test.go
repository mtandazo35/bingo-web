package auditoria

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"strings"
	"testing"
	"time"

	"bingo-web.local/api/internal/dbx"
	"bingo-web.local/api/internal/testsupport"
)

func TestHistorialOrdenYFiltro(t *testing.T) {
	db := testsupport.NuevaBD(t)
	ctx := context.Background()
	instante := time.Date(2026, 1, 2, 3, 4, 5, 0, time.UTC)
	for _, fila := range []struct {
		tipo string
		id   int
		min  int
	}{
		{"usuario", 8, 1}, {"usuario", 8, 2},
		{"usuario", 8, 3}, {"usuario", 9, 4},
	} {
		_, err := db.ExecContext(ctx, `INSERT INTO auditoria
			(accion, objetivo_tipo, objetivo_id, creado_en)
			VALUES ($1, $2, $3, $4)`, "usuario_editado", fila.tipo, fila.id,
			instante.Add(time.Duration(fila.min)*time.Minute))
		if err != nil {
			t.Fatal(err)
		}
	}
	pagina, err := Historial(ctx, db, "usuario", 8, 1, 10)
	if err != nil {
		t.Fatal(err)
	}
	if len(pagina.Items) != 3 || pagina.Total != 3 {
		t.Fatalf("página inesperada: %+v", pagina)
	}
	if pagina.Items[0].ID <= pagina.Items[1].ID || pagina.Items[1].ID <= pagina.Items[2].ID {
		t.Fatalf("orden incorrecto: %+v", pagina.Items)
	}
}

func TestHistorialPaginacion(t *testing.T) {
	db := testsupport.NuevaBD(t)
	ctx := context.Background()
	for i := 0; i < 5; i++ {
		if err := dbx.ConTx(ctx, db, func(tx *sql.Tx) error {
			return Registrar(ctx, tx, Evento{Accion: "zona_editada",
				ObjetivoTipo: "zona", ObjetivoID: 5})
		}); err != nil {
			t.Fatal(err)
		}
	}
	pagina, err := Historial(ctx, db, "zona", 5, 2, 2)
	if err != nil {
		t.Fatal(err)
	}
	if len(pagina.Items) != 2 || pagina.Total != 5 || pagina.Page != 2 || pagina.PageSize != 2 {
		t.Fatalf("paginación inesperada: %+v", pagina)
	}
}

func TestHistorialVacioYCamposNulos(t *testing.T) {
	db := testsupport.NuevaBD(t)
	ctx := context.Background()
	pagina, err := Historial(ctx, db, "zona", 99, 1, 20)
	if err != nil {
		t.Fatal(err)
	}
	b, err := json.Marshal(pagina)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(b), `"items":[]`) || pagina.Total != 0 {
		t.Fatalf("página vacía incorrecta: %s", b)
	}
	if err := dbx.ConTx(ctx, db, func(tx *sql.Tx) error {
		return Registrar(ctx, tx, Evento{Accion: "zona_creada", ObjetivoTipo: "zona",
			ObjetivoID: 3})
	}); err != nil {
		t.Fatal(err)
	}
	pagina, err = Historial(ctx, db, "zona", 3, 1, 20)
	if err != nil {
		t.Fatal(err)
	}
	registro := pagina.Items[0]
	serializado, err := json.Marshal(registro)
	if err != nil {
		t.Fatal(err)
	}
	var campos map[string]json.RawMessage
	if err := json.Unmarshal(serializado, &campos); err != nil {
		t.Fatal(err)
	}
	if string(campos["detalle"]) != "null" || string(campos["actor_id"]) != "null" {
		t.Fatalf("nulos serializados incorrectamente: %s", serializado)
	}
	fecha, err := time.Parse(time.RFC3339, registro.CreadoEn)
	if err != nil || !strings.HasSuffix(registro.CreadoEn, "Z") || fecha.Location() != time.UTC {
		t.Fatalf("fecha UTC inválida: %q, %v", registro.CreadoEn, err)
	}
}

func TestHistorialRechazaPaginacionInvalida(t *testing.T) {
	db := testsupport.NuevaBD(t)
	for _, valores := range [][2]int{{0, 10}, {1, 101}} {
		_, err := Historial(context.Background(), db, "zona", 1,
			valores[0], valores[1])
		if !errors.Is(err, ErrEventoInvalido) {
			t.Fatalf("se esperaba ErrEventoInvalido, llegó %v", err)
		}
	}
}
