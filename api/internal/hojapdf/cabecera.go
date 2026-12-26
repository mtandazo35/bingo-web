package hojapdf

// Encabezado es el aspecto de la parte de arriba (los mismos campos que eventos.Encabezado). Un color vacío es el
// automático. La vista previa de la web, VistaHoja.tsx, sigue estas mismas medidas.
type Encabezado struct {
	Textos            bool
	Alineacion        string
	Fondo             string
	Etiqueta          string
	TituloTamano      string
	TituloColor       string
	SubtituloTamano   string
	SubtituloColor    string
	OrganizadorTamano string
	OrganizadorColor  string
	// SinQR no dibuja el código QR; su sitio queda para los textos.
	SinQR bool
	// SinRotulo no rotula cada tabla; la franja dice «Tabla N.º» en vez de «Hoja N.º».
	SinRotulo bool
}

var (
	escalaTexto   = map[string]float64{"chico": 0.8, "normal": 1, "grande": 1.3}
	altosLado     = map[string]float64{"chico": 40, "normal": 62, "grande": 88}
	altosCompleto = map[string]float64{"chico": 60, "normal": 95, "grande": 140}
	altosTabla    = map[string]float64{"chico": 0.8, "normal": 1.15, "grande": 1.6}
)

type renglon struct {
	f      fuente
	tam    float64
	avance float64
	c      rgb
	s      string
}

// elegir devuelve el color pedido o el automático.
func elegir(pedido string, automatico rgb) (rgb, error) {
	if pedido == "" {
		return automatico, nil
	}
	return leerColor(pedido)
}

func renglones(d Diseno, principal rgb) ([]renglon, error) {
	e := d.Encabezado
	if !e.Textos {
		return nil, nil
	}
	titulo, texto, suave := principal.sobreBlanco(), negro, gris
	if e.Fondo != "" {
		fondo, err := leerColor(e.Fondo)
		if err != nil {
			return nil, err
		}
		titulo, texto, suave = fondo.contraste(), fondo.contraste(), fondo.contraste()
	}
	organizador := d.Organizador
	if organizador != "" && e.Etiqueta != "" {
		organizador = e.Etiqueta + " " + organizador
	}
	var r []renglon
	for _, x := range []struct {
		s, tamano, color string
		f                fuente
		tam, avance      float64
		automatico       rgb
	}{
		{d.Titulo, e.TituloTamano, e.TituloColor, negrita, 26, 24, titulo},
		{d.Subtitulo, e.SubtituloTamano, e.SubtituloColor, negrita, 13, 17, texto},
		{organizador, e.OrganizadorTamano, e.OrganizadorColor, normal, 10, 14, suave},
	} {
		if x.s == "" {
			continue
		}
		c, err := elegir(x.color, x.automatico)
		if err != nil {
			return nil, err
		}
		k := escalaTexto[x.tamano]
		r = append(r, renglon{x.f, x.tam * k, x.avance * k, c, x.s})
	}
	return r, nil
}

// dibujarCabecera pinta imágenes, textos y QR, y devuelve dónde empieza la franja del número.
func dibujarCabecera(l *lienzo, d Diseno, codigo [][]bool, principal rgb, fotos []*foto) (float64, error) {
	util := ancho - 2*margen
	textos, err := renglones(d, principal)
	if err != nil {
		return 0, err
	}
	type banda struct {
		fila
		y float64
	}
	y := margen
	var bandas []banda
	for _, f := range en(fotos, "completo") {
		b := enFila([]*foto{f}, map[string]float64{f.Tamano: altosCompleto[f.Tamano]}, 100, util)
		bandas = append(bandas, banda{b, y})
		y += b.h + 8
	}
	izquierda := enFila(en(fotos, "izquierda"), altosLado, 1.45, util*0.4)
	derecha := enFila(en(fotos, "derecha"), altosLado, 1.45, util*0.4)
	// El QR va siempre arriba a la derecha; las imágenes de ese lado, a su izquierda.
	anchoDer, altoDer := derecha.w, derecha.h
	if codigo != nil {
		if anchoDer > 0 {
			anchoDer += huecoImagenes + 2
		}
		anchoDer, altoDer = anchoDer+ladoQR, max(altoDer, ladoQR)
	}
	ocupa := func(w float64) float64 {
		if w == 0 {
			return 0
		}
		return w + 10
	}
	libre := util - ocupa(izquierda.w) - ocupa(anchoDer)
	centro := enFila(en(fotos, "centro"), altosLado, 4, libre)

	altoTexto := centro.h
	if centro.h > 0 {
		altoTexto += 4
	}
	anchoTexto := centro.w
	for i := range textos {
		t := &textos[i]
		t.s, t.tam = ajustar(t.f, t.tam, 6, libre, t.s)
		anchoTexto = max(anchoTexto, medir(t.f, t.tam, t.s))
		altoTexto += t.avance
	}
	altura := max(izquierda.h, altoDer, altoTexto)
	franja := y + altura + 10

	if d.Encabezado.Fondo != "" {
		c, err := leerColor(d.Encabezado.Fondo)
		if err != nil {
			return 0, err
		}
		l.caja(0, 0, ancho, franja, c)
	}
	for _, b := range bandas {
		b.pintar(l, margen+(util-b.w)/2, b.y, b.h)
	}
	izquierda.pintar(l, margen, y, izquierda.h)
	derecha.pintar(l, ancho-margen-anchoDer, y, derecha.h)
	if codigo != nil {
		if d.Encabezado.Fondo != "" {
			l.caja(ancho-margen-ladoQR-4, y-4, ladoQR+8, ladoQR+8, blanco)
		}
		l.codigoQR(ancho-margen-ladoQR, y, ladoQR, codigo)
	}

	// Centrado en la página mientras quepa; si un lado estorba, se corre lo justo.
	desde, hasta := margen+ocupa(izquierda.w), ancho-margen-ocupa(anchoDer)
	x, alinear := min(max(ancho/2, desde+anchoTexto/2), hasta-anchoTexto/2), 0.5
	switch d.Encabezado.Alineacion {
	case "izquierda":
		x, alinear = desde, 0
	case "derecha":
		x, alinear = hasta, 1
	}
	if centro.h > 0 {
		centro.pintar(l, x-centro.w*alinear, y, centro.h)
		y += centro.h + 4
	}
	for _, t := range textos {
		y += t.avance
		l.texto(t.f, t.tam, x, y, alinear, t.c, t.s)
	}
	return franja, nil
}
