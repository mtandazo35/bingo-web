package juego

import (
	"slices"
	"strings"
	"testing"
)

// carton de prueba: la casilla i lleva el número i+1, con el centro libre.
func cartonSimple() []byte {
	c := make([]byte, 25)
	for i := range c {
		c[i] = byte(i + 1)
	}
	c[centro] = 0
	return c
}

func cantados(bolas ...int) orden { return ordenDe(&Partida{Bolas: bolas}) }

func TestRevisarPorModalidad(t *testing.T) {
	for _, c := range []struct {
		nombre, modalidad string
		bolas             []int
		quedan, bola      int
		faltan            []int
	}{
		{"fila", Quina, []int{1, 2, 3, 4, 5}, 0, 5, nil},
		{"columna", Quina, []int{2, 7, 12, 17, 22}, 0, 5, nil},
		{"diagonal con el centro libre no vale", Quina, []int{1, 7, 19, 25}, 4, 0, nil},
		{"ni la otra diagonal", Quina, []int{5, 9, 17, 21}, 4, 0, nil},
		{"ni la fila del centro", Quina, []int{11, 12, 14, 15}, 4, 0, nil},
		{"ni la columna del centro", Quina, []int{3, 8, 18, 23}, 4, 0, nil},
		{"cinco sueltos no son quina", Quina, []int{1, 2, 3, 4, 10}, 1, 0, []int{5}},
		{"la segunda línea no cambia la bola", Quina, []int{1, 2, 3, 4, 5, 6, 7, 8, 9, 10}, 0, 5, nil},
		{"cruz", Cruz, []int{3, 8, 18, 23, 11, 12, 14, 15}, 0, 8, nil},
		{"cruz a medias", Cruz, []int{3, 8, 18, 23, 11, 12}, 2, 0, []int{14, 15}},
		{"una quina no es cruz", Cruz, []int{1, 2, 3, 4, 5}, 7, 0, nil},
		{"llena", Llena, []int{1, 2, 3, 4, 5}, 19, 0, nil},
	} {
		o := cantados(c.bolas...)
		r := o.revisar(c.modalidad, "", cartonSimple())
		if r.Quedan != c.quedan || r.Bola != c.bola || c.faltan != nil && !slices.Equal(r.Faltan, c.faltan) || r.Faltan == nil {
			t.Errorf("%s: %+v", c.nombre, r)
		}
	}
}

// Con número en el centro valen las doce líneas y ese número también tiene que salir.
func TestQuinaConNumeroEnElCentro(t *testing.T) {
	carton := cartonSimple()
	carton[centro] = 13
	for _, l := range [][]int{{1, 7, 13, 19, 25}, {5, 9, 13, 17, 21}, {11, 12, 13, 14, 15}, {3, 8, 13, 18, 23}} {
		o := cantados(l...)
		if r := o.revisar(Quina, "", carton); r.Quedan != 0 || r.Bola != 5 {
			t.Errorf("%v: %+v", l, r)
		}
		o = cantados(l[0], l[1], l[3], l[4])
		if r := o.revisar(Quina, "", carton); r.Quedan != 1 || !slices.Equal(r.Faltan, []int{13}) {
			t.Errorf("%v sin el centro: %+v", l, r)
		}
	}
}

func TestSeJuega(t *testing.T) {
	entera := strings.Repeat("1", 25)
	for _, c := range []struct {
		modalidad, figura string
		quiere            bool
	}{
		{Quina, llena, true}, {Quina, entera, true}, {Cruz, llena, true}, {Loco, equis, true}, {Llena, equis, true},
		// La X solo tiene las dos diagonales: con el centro libre no hay quina.
		{Quina, equis, false}, {Quina, equis[:centro] + "1" + equis[centro+1:], true}, {Cruz, equis, false},
		{Quina, "1101100000000000000011011", false}, {Loco, "1111000000000000000000000", false},
	} {
		if seJuega(c.modalidad, c.figura) != c.quiere {
			t.Errorf("%s con %s: se esperaba %v", c.modalidad, c.figura, c.quiere)
		}
	}
}

// Solo valen los cinco primeros números que salen: tener cinco más tarde no es bingo loco.
func TestLocoSonLosCincoPrimeros(t *testing.T) {
	for _, c := range []struct {
		nombre, sigue string
		bolas         []int
		quedan, bola  int
	}{
		{"sin bolas", Quina, nil, 5, 0},
		{"va bien con cuatro", Quina, []int{1, 9, 14, 20}, 1, 0},
		{"los cinco primeros", Quina, []int{1, 9, 14, 20, 25}, 0, 5},
		{"y sigue ganando con más bolas", Llena, []int{1, 9, 14, 20, 25, 70, 71}, 0, 5},
		{"falló la primera: ya va por la quina", Quina, []int{60, 1, 2}, 3, 0},
		{"cinco suyos, pero no los primeros", Quina, []int{60, 1, 9, 14, 20, 25}, 3, 0},
		{"sigue con quina", Quina, []int{60, 1, 2, 3, 4, 5}, 0, 6},
		{"sigue con llena: una quina no basta", Llena, []int{60, 1, 2, 3, 4, 5}, 19, 0},
		{"de antes de la regla: quina", "", []int{60, 1, 2, 3, 4, 5}, 0, 6},
	} {
		o := cantados(c.bolas...)
		if r := o.revisar(Loco, c.sigue, cartonSimple()); r.Quedan != c.quedan || r.Bola != c.bola || r.Faltan == nil {
			t.Errorf("%s: %+v", c.nombre, r)
		}
	}
	// El centro libre no es un número: con los cuatro de su diagonal y uno ajeno no gana.
	o := cantados(1, 7, 19, 25, 60)
	if r := o.revisar(Loco, Quina, cartonSimple()); r.Quedan == 0 {
		t.Errorf("centro libre: %+v", r)
	}
}

func TestPartidaDeLoco(t *testing.T) {
	b := nuevoBanco(t, 5)
	b.falla(b.pedir("POST", "/abrir", "2", m{"tablas": []int{2}, "modalidad": Loco}), 422, "validacion")
	b.falla(b.pedir("POST", "/abrir", "2", m{"tablas": []int{2}, "modalidad": Loco, "sigue": Cruz}), 422, "validacion")
	// La tabla 1 es una X con el centro libre: no tiene quina con la que seguir.
	b.falla(b.pedir("POST", "/abrir", "2", m{"tablas": []int{1}, "modalidad": Loco, "sigue": Quina}), 422, "validacion")
	p := b.ok("/abrir", m{"tablas": []int{2}, "modalidad": Quina, "sigue": Llena})
	if p.Sigue != "" {
		t.Fatalf("solo el loco sigue con otra: %+v", p)
	}
	b.ok("/cerrar", m{"partida": p.ID})
	p = b.ok("/abrir", m{"tablas": []int{2}, "modalidad": Loco, "sigue": Quina})
	if p.Sigue != Quina {
		t.Fatalf("no guardó con qué sigue: %+v", p)
	}
	carton := b.hoja(3).Cartones[1]
	for i, n := range []int{carton[0], carton[6], carton[13], carton[19], carton[20]} {
		b.falla(b.pedir("POST", "/premiar", "2", m{"partida": p.ID, "hoja": 3, "tabla": 2}), 409, "carton_incompleto")
		p = b.ok("/cantar", m{"partida": p.ID, "numero": n, "cantadas": i})
	}
	if p = b.ok("/premiar", m{"partida": p.ID, "hoja": 3, "tabla": 2}); p.Ganadores[0].Bola != 5 {
		t.Fatalf("ganador: %+v", p)
	}
}

func TestPartidaDeQuina(t *testing.T) {
	b := nuevoBanco(t, 5)
	b.falla(b.pedir("POST", "/abrir", "2", m{"tablas": []int{1, 2}, "modalidad": Cruz}), 422, "validacion")
	b.falla(b.pedir("POST", "/abrir", "2", m{"tablas": []int{2}, "modalidad": "otra"}), 422, "validacion")
	if p := b.ok("/abrir", m{"tablas": []int{2}}); p.Modalidad != Llena {
		t.Fatalf("sin decir modalidad: %+v", p)
	} else {
		b.ok("/cerrar", m{"partida": p.ID})
	}
	p := b.ok("/abrir", m{"tablas": []int{2}, "modalidad": Quina})
	fila := b.hoja(3).Cartones[1][:5]
	for i, n := range fila {
		b.falla(b.pedir("POST", "/premiar", "2", m{"partida": p.ID, "hoja": 3, "tabla": 2}), 409, "carton_incompleto")
		p = b.ok("/cantar", m{"partida": p.ID, "numero": n, "cantadas": i})
	}
	if c := leerComo[Completos](b, b.pedir("GET", "/completos", "2", nil)); c.Faltan != 0 || !slices.Contains(c.Hojas, Ganador{Hoja: 3, Tabla: 2, Bola: 5}) {
		t.Fatalf("completos: %+v", c)
	}
	if p = b.ok("/premiar", m{"partida": p.ID, "hoja": 3, "tabla": 2}); p.Modalidad != Quina || len(p.Ganadores) != 1 || p.Ganadores[0].Bola != 5 {
		t.Fatalf("ganador: %+v", p)
	}
}
