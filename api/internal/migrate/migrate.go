// Package migrate aplica las migraciones SQL de la aplicación.
// Cada migración es un archivo NNNN_nombre.sql; nunca se edita una ya aplicada.
// Un archivo no debe contener BEGIN ni COMMIT: se ejecuta en una transacción.
// El SQL es contenido fijo del repositorio, nunca entrada del usuario.
package migrate

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"fmt"
	"io/fs"
	"sort"
)

// claveBloqueo serializa los arranques que migran la misma base.
const claveBloqueo int64 = 0x706c616e74696c6c

// Up aplica las migraciones pendientes de fsys y devuelve sus nombres en orden.
func Up(ctx context.Context, db *sql.DB, fsys fs.FS) ([]string, error) {
	aplicadas := []string{}
	conn, err := db.Conn(ctx)
	if err != nil {
		return nil, fmt.Errorf("no pude conectar a la base: %w", err)
	}
	defer conn.Close()
	if _, err = conn.ExecContext(ctx, "SELECT pg_advisory_lock($1)", claveBloqueo); err != nil {
		return nil, fmt.Errorf("no pude bloquear las migraciones: %w", err)
	}
	defer conn.ExecContext(context.Background(), "SELECT pg_advisory_unlock($1)", claveBloqueo)
	_, err = conn.ExecContext(ctx, `CREATE TABLE IF NOT EXISTS migraciones (
		nombre text PRIMARY KEY, suma char(64) NOT NULL, aplicada_en timestamptz NOT NULL DEFAULT now())`)
	if err != nil {
		return nil, err
	}
	rows, err := conn.QueryContext(ctx, "SELECT nombre, suma FROM migraciones")
	if err != nil {
		return nil, err
	}
	previas := map[string]string{}
	for rows.Next() {
		var nombre, suma string
		if err = rows.Scan(&nombre, &suma); err != nil {
			rows.Close()
			return nil, err
		}
		previas[nombre] = suma
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return nil, err
	}
	archivos, err := fs.Glob(fsys, "*.sql")
	if err != nil {
		return nil, err
	}
	sort.Strings(archivos)
	for _, nombre := range archivos {
		contenido, err := fs.ReadFile(fsys, nombre)
		if err != nil {
			return aplicadas, err
		}
		h := sha256.Sum256(contenido)
		suma := hex.EncodeToString(h[:])
		if anterior, existe := previas[nombre]; existe {
			if anterior != suma {
				return aplicadas, fmt.Errorf("la migración %s ya estaba aplicada pero su contenido cambió; "+
					"no se edita una migración aplicada: crea una nueva", nombre)
			}
			continue
		}
		if err := aplicar(ctx, conn, nombre, suma, contenido); err != nil {
			return aplicadas, fmt.Errorf("falló la migración %s: %w", nombre, err)
		}
		aplicadas = append(aplicadas, nombre)
	}
	return aplicadas, nil
}

func aplicar(ctx context.Context, conn *sql.Conn, nombre, suma string, contenido []byte) error {
	tx, err := conn.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err = tx.ExecContext(ctx, string(contenido)); err != nil {
		return err
	}
	if _, err = tx.ExecContext(ctx, "INSERT INTO migraciones (nombre, suma) VALUES ($1, $2)", nombre, suma); err != nil {
		return err
	}
	return tx.Commit()
}
