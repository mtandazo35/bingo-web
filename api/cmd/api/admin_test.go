package main

import (
	"bytes"
	"context"
	"strings"
	"testing"

	"bingo-web.local/api/internal/testsupport"
)

func TestAdminInicialConBase(t *testing.T) {
	db := testsupport.NuevaBD(t)
	var salida bytes.Buffer
	var errores bytes.Buffer
	if codigo := adminInicialConBase(context.Background(), db, nil, &salida, &errores); codigo != 2 {
		t.Fatalf("sin correo: código %d", codigo)
	}
	salida.Reset()
	errores.Reset()
	args := []string{"--correo", "admin@local.test"}
	if codigo := adminInicialConBase(context.Background(), db, args, &salida, &errores); codigo != 0 {
		t.Fatalf("creación: código %d, error %s", codigo, errores.String())
	}
	lineas := strings.Split(strings.TrimSpace(salida.String()), "\n")
	clave := lineas[1][len("Clave (se muestra una sola vez): "):]
	if !strings.Contains(salida.String(), "admin@local.test") || len(clave) != 24 {
		t.Fatalf("salida inesperada: %q", salida.String())
	}
	salida.Reset()
	errores.Reset()
	if codigo := adminInicialConBase(context.Background(), db, args, &salida, &errores); codigo != 1 {
		t.Fatalf("segunda creación: código %d", codigo)
	}
	if strings.Contains(errores.String(), clave) {
		t.Fatalf("el error reveló la clave: %q", errores.String())
	}
}
