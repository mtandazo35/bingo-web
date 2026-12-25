package dbx

import (
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

func TestLimitador_VentanaFijaPorId(t *testing.T) {
	ahora := time.Date(2026, 11, 6, 12, 0, 0, 0, time.UTC)
	l := NuevoLimitador(3, time.Minute, func() time.Time { return ahora })
	for i := 0; i < 3; i++ {
		if ok, espera := l.Reservar(1); !ok || espera != 0 {
			t.Fatalf("el intento %d debía permitirse (ok=%v espera=%d)", i+1, ok, espera)
		}
	}
	ok, espera := l.Reservar(1)
	if ok || espera < 1 || espera > 61 {
		t.Errorf("el 4.º debía bloquearse con 1..61 s de espera: ok=%v espera=%d", ok, espera)
	}
	if ok, _ := l.Reservar(2); !ok {
		t.Error("otro id no debe verse afectado")
	}
	// Un intento bloqueado NO se cuenta ni alarga la ventana.
	ahora = ahora.Add(30 * time.Second)
	if ok, espera := l.Reservar(1); ok || espera < 29 || espera > 31 {
		t.Errorf("a mitad de la ventana: ok=%v espera=%d (debía faltar ~30 s)", ok, espera)
	}
	// Pasada la ventana (desde el PRIMER intento) se permite de nuevo.
	ahora = ahora.Add(31 * time.Second)
	if ok, _ := l.Reservar(1); !ok {
		t.Error("pasada la ventana debía permitirse")
	}
}

func TestLimitador_LiberarDevuelveTodosLosIntentos(t *testing.T) {
	ahora := time.Date(2026, 11, 6, 12, 0, 0, 0, time.UTC)
	l := NuevoLimitador(2, time.Hour, func() time.Time { return ahora })
	l.Reservar(7)
	l.Reservar(7)
	if ok, _ := l.Reservar(7); ok {
		t.Fatal("debía estar agotado")
	}
	l.Liberar(7)
	for i := 0; i < 2; i++ {
		if ok, _ := l.Reservar(7); !ok {
			t.Fatalf("tras liberar, el intento %d debía permitirse", i+1)
		}
	}
	l.Liberar(12345) // un id sin cuenta no hace nada ni falla
}

func TestLimitador_ConReloj(t *testing.T) {
	ahora := time.Date(2026, 11, 6, 12, 0, 0, 0, time.UTC)
	l := NuevoLimitador(1, time.Minute, time.Now)
	ret := l.ConReloj(func() time.Time { return ahora })
	if ret != l {
		t.Error("ConReloj debía devolver el mismo limitador (encadenable)")
	}
	l.Reservar(1)
	if ok, _ := l.Reservar(1); ok {
		t.Fatal("debía estar agotado")
	}
	ahora = ahora.Add(2 * time.Minute)
	if ok, _ := l.Reservar(1); !ok {
		t.Error("con el reloj inyectado adelantado debía permitirse")
	}
}

// Una ráfaga en paralelo NO esquiva el límite: se reserva antes de actuar, así que de N
// peticiones simultáneas pasan exactamente `max`. Con -race también prueba que es seguro.
func TestLimitador_RafagaEnParaleloRespetaElTope(t *testing.T) {
	const max, peticiones = 10, 200
	l := NuevoLimitador(max, time.Hour, time.Now)
	var permitidas atomic.Int32
	var wg sync.WaitGroup
	arranque := make(chan struct{})
	for i := 0; i < peticiones; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			<-arranque
			if ok, _ := l.Reservar(42); ok {
				permitidas.Add(1)
			}
		}()
	}
	close(arranque)
	wg.Wait()
	if n := permitidas.Load(); n != max {
		t.Errorf("pasaron %d de %d peticiones simultáneas; el tope es %d", n, peticiones, max)
	}
}

func TestLimitador_PodaLasCuentasCaducadas(t *testing.T) {
	ahora := time.Date(2026, 11, 6, 12, 0, 0, 0, time.UTC)
	l := NuevoLimitador(1, time.Minute, func() time.Time { return ahora })
	for id := int64(1); id <= 1001; id++ {
		l.Reservar(id)
	}
	ahora = ahora.Add(2 * time.Minute) // todas caducadas
	l.Reservar(5000)                   // dispara la poda (hay más de 1000 cuentas)
	l.mu.Lock()
	n := len(l.cuentas)
	l.mu.Unlock()
	if n != 1 {
		t.Errorf("quedaron %d cuentas tras la poda; esperaba solo la reciente", n)
	}
}
