package auditoria

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"reflect"
	"strings"
	"testing"
	"time"

	"bingo-web.local/api/internal/dbx"
	"bingo-web.local/api/internal/testsupport"
)

func TestRegistrarEventoCompleto(t *testing.T) {
	db := testsupport.NuevaBD(t)
	ctx := context.Background()
	detalle := map[string]any{"cambios": map[string]any{
		"nombre": Cambio{Antes: "A", Despues: "B"},
	}}
	err := dbx.ConTx(ctx, db, func(tx *sql.Tx) error {
		return Registrar(ctx, tx, Evento{
			ActorID: 7, Accion: "usuario_creado", ObjetivoTipo: "usuario",
			ObjetivoID: 9, Detalle: detalle, IP: "192.0.2.1",
		})
	})
	if err != nil {
		t.Fatal(err)
	}
	var actor, id int64
	var accion, tipo, ip string
	var jsonDetalle string
	var creado time.Time
	err = db.QueryRowContext(ctx, `SELECT actor_id, accion, objetivo_tipo,
		objetivo_id, detalle::text, ip, creado_en FROM auditoria`).Scan(
		&actor, &accion, &tipo, &id, &jsonDetalle, &ip, &creado)
	if err != nil {
		t.Fatal(err)
	}
	var recibido any
	if err := json.Unmarshal([]byte(jsonDetalle), &recibido); err != nil {
		t.Fatal(err)
	}
	var esperado any
	contenido, _ := json.Marshal(detalle)
	if err := json.Unmarshal(contenido, &esperado); err != nil {
		t.Fatal(err)
	}
	if actor != 7 || accion != "usuario_creado" || tipo != "usuario" || id != 9 ||
		ip != "192.0.2.1" || time.Since(creado) > time.Minute ||
		!reflect.DeepEqual(recibido, esperado) {
		t.Fatalf("fila inesperada: %d %s %s %d %s %v", actor, accion, tipo, id, ip, recibido)
	}
}

func TestRegistrarRollbackConCambio(t *testing.T) {
	db := testsupport.NuevaBD(t)
	ctx := context.Background()
	if _, err := db.ExecContext(ctx, `CREATE TABLE cambios_prueba (id integer)`); err != nil {
		t.Fatal(err)
	}
	fallo := errors.New("fallo deliberado")
	err := dbx.ConTx(ctx, db, func(tx *sql.Tx) error {
		if _, err := tx.ExecContext(ctx, `INSERT INTO cambios_prueba VALUES (1)`); err != nil {
			return err
		}
		if err := Registrar(ctx, tx, Evento{Accion: "usuario_creado",
			ObjetivoTipo: "usuario", ObjetivoID: 1}); err != nil {
			return err
		}
		return fallo
	})
	if !errors.Is(err, fallo) {
		t.Fatalf("error inesperado: %v", err)
	}
	var cambios, eventos int
	if err := db.QueryRowContext(ctx, `SELECT count(*) FROM cambios_prueba`).Scan(&cambios); err != nil {
		t.Fatal(err)
	}
	if err := db.QueryRowContext(ctx, `SELECT count(*) FROM auditoria`).Scan(&eventos); err != nil {
		t.Fatal(err)
	}
	if cambios != 0 || eventos != 0 {
		t.Fatalf("quedaron cambios=%d eventos=%d", cambios, eventos)
	}
}

func TestRegistrarNulos(t *testing.T) {
	db := testsupport.NuevaBD(t)
	ctx := context.Background()
	for _, actor := range []int64{0, -3} {
		err := dbx.ConTx(ctx, db, func(tx *sql.Tx) error {
			return Registrar(ctx, tx, Evento{ActorID: actor, Accion: "zona_creada",
				ObjetivoTipo: "zona", ObjetivoID: 0})
		})
		if err != nil {
			t.Fatal(err)
		}
	}
	var actores, objetivos, detalles int
	if err := db.QueryRowContext(ctx, `SELECT count(*) FILTER (WHERE actor_id IS NULL),
		count(*) FILTER (WHERE objetivo_id IS NULL), count(*) FILTER (WHERE detalle IS NULL)
		FROM auditoria`).Scan(&actores, &objetivos, &detalles); err != nil {
		t.Fatal(err)
	}
	if actores != 2 || objetivos != 2 || detalles != 2 {
		t.Fatalf("nulos: actor=%d objetivo=%d detalle=%d", actores, objetivos, detalles)
	}
}

func TestRegistrarRechazaEventosInvalidos(t *testing.T) {
	db := testsupport.NuevaBD(t)
	ctx := context.Background()
	casos := []Evento{
		{ObjetivoTipo: "usuario"},
		{Accion: strings.Repeat("a", 61), ObjetivoTipo: "usuario"},
		{Accion: "Usuario", ObjetivoTipo: "usuario"},
		{Accion: "usuario creado", ObjetivoTipo: "usuario"},
		{Accion: "usuario_creado"},
		{Accion: "usuario_creado", ObjetivoTipo: strings.Repeat("a", 31)},
		{Accion: "usuario_creado", ObjetivoTipo: "usuario", ObjetivoID: -1},
	}
	for _, evento := range casos {
		err := dbx.ConTx(ctx, db, func(tx *sql.Tx) error {
			return Registrar(ctx, tx, evento)
		})
		if !errors.Is(err, ErrEventoInvalido) {
			t.Fatalf("se esperaba ErrEventoInvalido, llegó %v", err)
		}
	}
	var total int
	if err := db.QueryRowContext(ctx, `SELECT count(*) FROM auditoria`).Scan(&total); err != nil {
		t.Fatal(err)
	}
	if total != 0 {
		t.Fatalf("se insertaron %d eventos", total)
	}
}

func TestRegistrarDefensaDeSecretos(t *testing.T) {
	db := testsupport.NuevaBD(t)
	ctx := context.Background()
	casos := []any{
		map[string]any{"clave": "ficticia"},
		map[string]any{"Password": "ficticia"},
		map[string]any{"token_sesion": "ficticio"},
		map[string]any{"hash_clave": "ficticio"},
		map[string]any{"cambios": map[string]any{"contraseña": "ficticia"}},
		[]any{map[string]any{"secret": "ficticio"}},
	}
	for _, detalle := range casos {
		err := dbx.ConTx(ctx, db, func(tx *sql.Tx) error {
			return Registrar(ctx, tx, Evento{Accion: "usuario_editado",
				ObjetivoTipo: "usuario", Detalle: detalle})
		})
		if !errors.Is(err, ErrEventoInvalido) {
			t.Fatalf("se esperaba ErrEventoInvalido, llegó %v", err)
		}
	}
	err := dbx.ConTx(ctx, db, func(tx *sql.Tx) error {
		return Registrar(ctx, tx, Evento{Accion: "usuario_editado",
			ObjetivoTipo: "usuario", Detalle: map[string]string{"nota": "cambió la clave"}})
	})
	if err != nil {
		t.Fatal(err)
	}
	var total int
	if err := db.QueryRowContext(ctx, `SELECT count(*) FROM auditoria`).Scan(&total); err != nil {
		t.Fatal(err)
	}
	if total != 1 {
		t.Fatalf("se esperaba un evento, llegó %d", total)
	}
}

func TestRegistrarRecortaDetalleEIP(t *testing.T) {
	db := testsupport.NuevaBD(t)
	ctx := context.Background()
	detalle := map[string]string{"nota": strings.Repeat("x", MaxDetalle)}
	b, err := json.Marshal(detalle)
	if err != nil {
		t.Fatal(err)
	}
	err = dbx.ConTx(ctx, db, func(tx *sql.Tx) error {
		return Registrar(ctx, tx, Evento{Accion: "zona_creada", ObjetivoTipo: "zona",
			Detalle: detalle, IP: strings.Repeat("1", 60)})
	})
	if err != nil {
		t.Fatal(err)
	}
	var recibido string
	var ip string
	if err := db.QueryRowContext(ctx, `SELECT detalle::text, ip FROM auditoria`).Scan(
		&recibido, &ip); err != nil {
		t.Fatal(err)
	}
	var recortado struct {
		Recortado bool `json:"recortado"`
		Bytes     int  `json:"bytes"`
	}
	if err := json.Unmarshal([]byte(recibido), &recortado); err != nil {
		t.Fatal(err)
	}
	if !recortado.Recortado || recortado.Bytes != len(b) || ip != strings.Repeat("1", MaxIP) {
		t.Fatalf("detalle/IP inesperados: %+v %q", recortado, ip)
	}
}

func TestRegistrarRequiereSQLTx(t *testing.T) {
	tipo := reflect.TypeOf(Registrar)
	if tipo.In(1) != reflect.TypeOf((*sql.Tx)(nil)) {
		t.Fatalf("segundo parámetro inesperado: %v", tipo.In(1))
	}
}
