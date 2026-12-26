// Package config reúne toda la configuración genérica del servidor, leída del entorno.
//
// Ningún otro paquete lee variables de entorno: todo pasa por aquí, así hay un
// único sitio donde ver qué se puede configurar y con qué valores por defecto.
package config

import (
	"errors"
	"fmt"
	"net"
	"net/netip"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"
)

// Config contiene la configuración genérica de la API.
type Config struct {
	// HTTPAddr es la dirección de escucha indicada por HTTP_ADDR.
	HTTPAddr string
	// DBDSN es la conexión a la base indicada por DB_DSN.
	DBDSN string `json:"-"`
	// CookieSecure indica si COOKIE_SECURE marca las cookies como seguras.
	CookieSecure bool
	// TrustedProxies contiene las redes indicadas por TRUSTED_PROXIES.
	TrustedProxies []netip.Prefix
	// PublicURL es la dirección con la que se entra al sistema, indicada por PUBLIC_URL, sin barra final. La llevan los
	// códigos QR de las hojas; vacía, el QR solo lleva el código de la hoja.
	PublicURL string
	// ActualizacionDir es la carpeta compartida con el actualizador del servidor, indicada por ACTUALIZACION_DIR; vacía,
	// no se puede actualizar desde la pantalla.
	ActualizacionDir string
	// SesionInactividad es la duración indicada por SESSION_IDLE_MINUTES.
	SesionInactividad time.Duration
	// SesionAbsoluta es la duración indicada por SESSION_ABSOLUTE_HOURS.
	SesionAbsoluta time.Duration
	// LoginMaxFallosIP es el límite indicado por LOGIN_MAX_FAILS_IP.
	LoginMaxFallosIP int
	// LoginMaxFallosCorreoIP es el límite indicado por LOGIN_MAX_FAILS_CORREO_IP.
	LoginMaxFallosCorreoIP int
	// LoginMaxFallosCorreo es el límite indicado por LOGIN_MAX_FAILS_CORREO.
	LoginMaxFallosCorreo int
	// LoginVentana es la duración indicada por LOGIN_WINDOW_MINUTES.
	LoginVentana time.Duration
}

// Load lee la configuración del entorno del proceso.
func Load() (Config, error) { return FromEnv(os.Getenv) }

// FromEnv carga y valida la configuración usando el lector indicado.
func FromEnv(get func(string) string) (Config, error) {
	var errs []error
	c := Config{
		HTTPAddr:         texto(get, "HTTP_ADDR", ":8080"),
		DBDSN:            strings.TrimSpace(get("DB_DSN")),
		ActualizacionDir: strings.TrimSpace(get("ACTUALIZACION_DIR")),
	}
	if c.DBDSN == "" {
		errs = append(errs, errors.New("DB_DSN es obligatoria"))
	}
	c.PublicURL = direccion(get, "PUBLIC_URL", &errs)
	c.CookieSecure = booleano(get, "COOKIE_SECURE", false, &errs)
	c.SesionInactividad = time.Duration(entero(get, "SESSION_IDLE_MINUTES", 480, &errs)) * time.Minute
	c.SesionAbsoluta = time.Duration(entero(get, "SESSION_ABSOLUTE_HOURS", 24, &errs)) * time.Hour
	c.LoginMaxFallosIP = entero(get, "LOGIN_MAX_FAILS_IP", 20, &errs)
	c.LoginMaxFallosCorreoIP = entero(get, "LOGIN_MAX_FAILS_CORREO_IP", 10, &errs)
	c.LoginMaxFallosCorreo = entero(get, "LOGIN_MAX_FAILS_CORREO", 50, &errs)
	c.LoginVentana = time.Duration(entero(get, "LOGIN_WINDOW_MINUTES", 15, &errs)) * time.Minute
	proxies, err := parsearProxies(get("TRUSTED_PROXIES"))
	if err != nil {
		errs = append(errs, err)
	}
	c.TrustedProxies = proxies
	if c.SesionInactividad > c.SesionAbsoluta {
		errs = append(errs, errors.New("SESSION_IDLE_MINUTES no puede superar a SESSION_ABSOLUTE_HOURS"))
	}
	if err := errors.Join(errs...); err != nil {
		return Config{}, fmt.Errorf("configuración inválida: %w", err)
	}
	return c, nil
}

// String oculta las credenciales al imprimir la configuración.
func (c Config) String() string {
	type visible Config
	c.DBDSN = "[oculto]"
	return fmt.Sprintf("%+v", visible(c))
}

// GoString mantiene la ocultación también con el formato de diagnóstico de Go.
func (c Config) GoString() string { return c.String() }

// texto devuelve el valor no vacío recortado o el defecto indicado.
func texto(get func(string) string, clave, defecto string) string {
	if v := strings.TrimSpace(get(clave)); v != "" {
		return v
	}
	return defecto
}

// maxDireccion deja sitio en el QR para la ruta y el código de la hoja.
const maxDireccion = 60

// direccion lee una URL http(s) sin consulta ni barra final, o añade un error.
func direccion(get func(string) string, clave string, errs *[]error) string {
	v := strings.TrimRight(strings.TrimSpace(get(clave)), "/")
	if v == "" {
		return ""
	}
	u, err := url.Parse(v)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" || u.User != nil || strings.ContainsAny(v, "?# ") ||
		len(v) > maxDireccion {
		*errs = append(*errs, fmt.Errorf("%s debe ser como https://bingo.ejemplo.com, de hasta %d caracteres", clave, maxDireccion))
		return ""
	}
	return v
}

// entero lee un entero positivo o añade un error y devuelve el defecto.
func entero(get func(string) string, clave string, defecto int, errs *[]error) int {
	v := strings.TrimSpace(get(clave))
	if v == "" {
		return defecto
	}
	n, err := strconv.Atoi(v)
	if err != nil || n <= 0 {
		*errs = append(*errs, fmt.Errorf("%s debe ser un entero positivo (recibido %q)", clave, v))
		return defecto
	}
	return n
}

// booleano lee los valores booleanos admitidos o añade un error.
func booleano(get func(string) string, clave string, defecto bool, errs *[]error) bool {
	v := strings.TrimSpace(strings.ToLower(get(clave)))
	switch v {
	case "":
		return defecto
	case "1", "true", "si", "sí", "yes":
		return true
	case "0", "false", "no":
		return false
	}
	*errs = append(*errs, fmt.Errorf("%s debe ser true o false (recibido %q)", clave, v))
	return defecto
}

// redPropia, en TRUSTED_PROXIES, son las redes a las que está conectado este equipo o contenedor.
const redPropia = "red-propia"

func redesDe(direcciones []net.Addr) []netip.Prefix {
	var out []netip.Prefix
	for _, d := range direcciones {
		p, err := netip.ParsePrefix(d.String())
		if err == nil && !p.Addr().IsLoopback() && !p.Addr().IsLinkLocalUnicast() {
			out = append(out, p.Masked())
		}
	}
	return out
}

// parsearProxies convierte direcciones y redes separadas por comas en prefijos.
func parsearProxies(v string) ([]netip.Prefix, error) {
	var out []netip.Prefix
	for _, parte := range strings.Split(v, ",") {
		parte = strings.TrimSpace(parte)
		if parte == "" {
			continue
		}
		if parte == redPropia {
			direcciones, err := net.InterfaceAddrs()
			if err != nil {
				return nil, fmt.Errorf("TRUSTED_PROXIES: no se pudo leer la red: %w", err)
			}
			out = append(out, redesDe(direcciones)...)
			continue
		}
		if p, err := netip.ParsePrefix(parte); err == nil {
			out = append(out, p.Masked())
			continue
		}
		a, err := netip.ParseAddr(parte)
		if err != nil {
			return nil, fmt.Errorf("TRUSTED_PROXIES: %q no es una IP ni un CIDR", parte)
		}
		out = append(out, netip.PrefixFrom(a, a.BitLen()))
	}
	return out, nil
}
