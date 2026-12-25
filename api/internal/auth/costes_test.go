package auth

import (
	"testing"

	"golang.org/x/crypto/bcrypt"

	"bingo-web.local/api/internal/password"
)

func TestCosteBcryptYAcotarCoste(t *testing.T) {
	hash, err := bcrypt.GenerateFromPassword([]byte("clave prueba"), bcrypt.MinCost)
	if err != nil {
		t.Fatal(err)
	}
	if coste, ok := costeBcrypt(string(hash)); !ok || coste != bcrypt.MinCost {
		t.Fatalf("costeBcrypt = (%d, %v), esperado (%d, true)", coste, ok, bcrypt.MinCost)
	}
	if _, ok := costeBcrypt("basura"); ok {
		t.Fatal("costeBcrypt aceptó basura")
	}
	for _, caso := range []struct {
		entrada  int
		esperado int
	}{{-1, 4}, {4, 4}, {12, 12}, {31, 31}, {32, 31}} {
		if got := acotarCoste(caso.entrada); got != caso.esperado {
			t.Errorf("acotarCoste(%d) = %d, esperado %d", caso.entrada, got, caso.esperado)
		}
	}
}

func TestComprobarClaveIgualaCosteDeCuentaInexistente(t *testing.T) {
	const clave = "Clave-Prueba-9"
	hash, err := bcrypt.GenerateFromPassword([]byte(clave), bcrypt.MinCost)
	if err != nil {
		t.Fatal(err)
	}
	s := &Service{verificar: password.Verify, falsos: nuevaCacheFalsos()}
	if !s.comprobarClave(true, string(hash), clave) {
		t.Fatal("la clave correcta no se verificó")
	}
	if s.comprobarClave(true, string(hash), "clave incorrecta") {
		t.Fatal("se aceptó una clave incorrecta")
	}
	var hashes []string
	s.verificar = func(hash, raw string) bool {
		hashes = append(hashes, hash)
		return password.Verify(hash, raw)
	}
	if s.comprobarClave(false, "", "clave cualquiera") {
		t.Fatal("se aceptó una cuenta inexistente")
	}
	if len(hashes) != 1 {
		t.Fatalf("se hicieron %d comparaciones, esperada 1", len(hashes))
	}
	if coste, ok := costeBcrypt(hashes[0]); !ok || coste != acotarCoste(password.Cost) {
		t.Fatalf("hash falso con coste (%d, %v), esperado %d", coste, ok, password.Cost)
	}
}

func TestCacheFalsosEsEstableYValida(t *testing.T) {
	c := nuevaCacheFalsos()
	for _, coste := range []int{bcrypt.MinCost, bcrypt.MinCost + 1} {
		hash := c.para(coste)
		if got, ok := costeBcrypt(hash); !ok || got != coste {
			t.Errorf("hash falso con coste (%d, %v), esperado %d", got, ok, coste)
		}
		if c.para(coste) != hash {
			t.Errorf("el hash falso para coste %d cambió", coste)
		}
	}
}
