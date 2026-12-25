package auth

import (
	"crypto/rand"
	"encoding/hex"
	"regexp"
	"strconv"
	"sync"

	"golang.org/x/crypto/bcrypt"

	"bingo-web.local/api/internal/password"
)

// Tiempo uniforme: el login compara siempre el trabajo de bcrypt del coste configurado.
// La sección 4 de docs/modulos/usuarios.md exige usar un hash falso si la cuenta no existe.
var reBcrypt = regexp.MustCompile(`^\$2[abxy]\$(0[4-9]|[12][0-9]|3[01])\$[./A-Za-z0-9]{53}$`)

// costeBcrypt devuelve el coste de un hash bcrypt bien formado.
func costeBcrypt(hash string) (int, bool) {
	m := reBcrypt.FindStringSubmatch(hash)
	if m == nil {
		return 0, false
	}
	c, err := strconv.Atoi(m[1])
	return c, err == nil
}

// acotarCoste deja el coste dentro del rango que admite bcrypt.
func acotarCoste(c int) int {
	return min(max(c, bcrypt.MinCost), bcrypt.MaxCost)
}

// cacheFalsos guarda un hash falso por coste, generado la primera vez que se pide.
type cacheFalsos struct {
	mu sync.Mutex
	m  map[int]*falso
}

type falso struct {
	una  sync.Once
	hash string
}

func nuevaCacheFalsos() *cacheFalsos { return &cacheFalsos{m: map[int]*falso{}} }

// para devuelve el hash falso de ese coste, acotado al rango de bcrypt.
func (c *cacheFalsos) para(coste int) string {
	coste = acotarCoste(coste)
	c.mu.Lock()
	f, ok := c.m[coste]
	if !ok {
		f = &falso{}
		c.m[coste] = f
	}
	c.mu.Unlock()
	f.una.Do(func() { f.hash = generarFalso(coste) })
	return f.hash
}

// precalentar genera los hashes falsos desde el coste mínimo hasta el indicado.
func (c *cacheFalsos) precalentar(hasta int) {
	for k := bcrypt.MinCost; k <= acotarCoste(hasta); k++ {
		c.para(k)
	}
}

// generarFalso calcula bcrypt de una clave aleatoria que nadie conoce.
func generarFalso(coste int) string {
	b := make([]byte, 24)
	if _, err := rand.Read(b); err != nil {
		panic("auth: aleatoriedad del sistema no disponible: " + err.Error())
	}
	h, err := bcrypt.GenerateFromPassword([]byte(hex.EncodeToString(b)), coste)
	if err != nil {
		panic("auth: no se pudo calcular un hash falso: " + err.Error())
	}
	return string(h)
}

// comprobarClave verifica la clave y usa un hash falso si no existe una cuenta válida.
func (s *Service) comprobarClave(existe bool, hash, raw string) bool {
	objetivo := acotarCoste(password.Cost)
	coste, esBcrypt := costeBcrypt(hash)
	if !existe || !esBcrypt {
		_ = s.verificar(s.falsos.para(objetivo), raw)
		return false
	}
	ok := s.verificar(hash, raw)
	for k := coste; k < objetivo; k++ {
		_ = s.verificar(s.falsos.para(k), raw)
	}
	return ok
}
