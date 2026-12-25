package dbx

import (
	"sync"
	"time"
)

// Limitador cuenta intentos por id (normalmente el usuario de la sesión) en una
// ventana fija. Está en memoria: vale para un solo proceso (la API corre en uno).
// Quien lo usa decide si una operación correcta cuenta (el cambio de clave propio:
// sí) o se borra con Liberar.
//
// Úsalo SOLO en operaciones abiertas a cualquier autenticado que sean un oráculo o
// escriban auditoría sin tope; no en el CRUD administrativo.
type Limitador struct {
	mu      sync.Mutex
	max     int
	ventana time.Duration
	ahora   func() time.Time
	cuentas map[int64]*cuentaIntentos
}

type cuentaIntentos struct {
	n     int
	desde time.Time
}

// NuevoLimitador permite max intentos por id en cada ventana. ahora es el reloj
// (time.Now en producción; las pruebas inyectan uno propio para no esperar).
func NuevoLimitador(max int, ventana time.Duration, ahora func() time.Time) *Limitador {
	return &Limitador{max: max, ventana: ventana, ahora: ahora, cuentas: map[int64]*cuentaIntentos{}}
}

// ConReloj sustituye el reloj (para pruebas, sin esperar tiempo real). Es seguro
// llamarlo con el limitador en uso.
func (l *Limitador) ConReloj(ahora func() time.Time) *Limitador {
	l.mu.Lock()
	defer l.mu.Unlock()
	l.ahora = ahora
	return l
}

// Reservar anota un intento ANTES de actuar (así una ráfaga en paralelo no lo
// esquiva). Devuelve false y los segundos que faltan si ya se agotaron los de la
// ventana.
func (l *Limitador) Reservar(id int64) (bool, int) {
	l.mu.Lock()
	defer l.mu.Unlock()
	ahora := l.ahora()
	if len(l.cuentas) > 1000 { // poda de cuentas caducadas
		for k, c := range l.cuentas {
			if ahora.Sub(c.desde) >= l.ventana {
				delete(l.cuentas, k)
			}
		}
	}
	c := l.cuentas[id]
	if c == nil || ahora.Sub(c.desde) >= l.ventana {
		c = &cuentaIntentos{desde: ahora}
		l.cuentas[id] = c
	}
	if c.n >= l.max {
		resto := int(c.desde.Add(l.ventana).Sub(ahora).Seconds()) + 1
		return false, max(resto, 1)
	}
	c.n++
	return true, 0
}

// Liberar borra la cuenta del id (vuelve a tener todos sus intentos).
func (l *Limitador) Liberar(id int64) {
	l.mu.Lock()
	defer l.mu.Unlock()
	delete(l.cuentas, id)
}
