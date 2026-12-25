package main

import (
	"context"
	"os"
	"strings"
	"testing"
	"time"
)

// 8: el pool se abre y responde a una comprobación de conexión.
func TestAbrirBaseDisponible(t *testing.T) {
	db, err := abrirBase(context.Background(), os.Getenv("TEST_DB_DSN"), 5*time.Second)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err := db.PingContext(context.Background()); err != nil {
		t.Fatal(err)
	}
}

// 9: un servidor inexistente agota el plazo de espera.
func TestAbrirBaseNoDisponible(t *testing.T) {
	inicio := time.Now()
	dsn := "postgres://u:p@nohay.invalid:5432/x?sslmode=disable&connect_timeout=1"
	db, err := abrirBase(context.Background(), dsn, 2*time.Second)
	if db != nil {
		db.Close()
		t.Fatal("se abrió una base inexistente")
	}
	if err == nil || !strings.Contains(err.Error(), "no respondió") {
		t.Fatalf("error = %v", err)
	}
	if transcurrido := time.Since(inicio); transcurrido >= 10*time.Second {
		t.Fatalf("la espera tardó %s", transcurrido)
	}
}
