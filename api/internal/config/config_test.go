package config

import (
	"fmt"
	"net"
	"net/netip"
	"strings"
	"testing"
	"time"
)

func entorno(m map[string]string) func(string) string {
	return func(k string) string { return m[k] }
}

func TestDefectos(t *testing.T) {
	c, err := FromEnv(entorno(map[string]string{"DB_DSN": "postgres://u:p@db.test/x"}))
	if err != nil {
		t.Fatal(err)
	}
	if c.HTTPAddr != ":8080" || c.CookieSecure || c.SesionInactividad != 480*time.Minute ||
		c.SesionAbsoluta != 24*time.Hour || c.LoginMaxFallosIP != 20 ||
		c.LoginMaxFallosCorreoIP != 10 || c.LoginMaxFallosCorreo != 50 || c.LoginVentana != 15*time.Minute ||
		len(c.TrustedProxies) != 0 {
		t.Fatalf("defectos inesperados: %+v", c)
	}
}

func TestDSNObligatoria(t *testing.T) {
	for _, dsn := range []string{"", "   "} {
		_, err := FromEnv(entorno(map[string]string{"DB_DSN": dsn}))
		if err == nil || !strings.Contains(err.Error(), "DB_DSN es obligatoria") {
			t.Fatalf("error inesperado para %q: %v", dsn, err)
		}
	}
}

func TestValoresPersonalizados(t *testing.T) {
	m := map[string]string{
		"HTTP_ADDR": " 127.0.0.1:9090 ", "DB_DSN": " postgres://u:p@db.test/x ",
		"COOKIE_SECURE": "TRUE", "SESSION_IDLE_MINUTES": "30", "SESSION_ABSOLUTE_HOURS": "2",
		"LOGIN_MAX_FAILS_IP": "3", "LOGIN_MAX_FAILS_CORREO_IP": "4", "LOGIN_MAX_FAILS_CORREO": "5",
		"LOGIN_WINDOW_MINUTES": "6", "TRUSTED_PROXIES": "192.0.2.10",
	}
	c, err := FromEnv(entorno(m))
	if err != nil {
		t.Fatal(err)
	}
	if c.HTTPAddr != "127.0.0.1:9090" || c.DBDSN != "postgres://u:p@db.test/x" || !c.CookieSecure ||
		c.SesionInactividad != 30*time.Minute || c.SesionAbsoluta != 2*time.Hour ||
		c.LoginMaxFallosIP != 3 || c.LoginMaxFallosCorreoIP != 4 || c.LoginMaxFallosCorreo != 5 ||
		c.LoginVentana != 6*time.Minute {
		t.Fatalf("valores inesperados: %+v", c)
	}
}

func TestCookieSecure(t *testing.T) {
	for _, valor := range []string{"TRUE", "sí", "1"} {
		c, err := FromEnv(entorno(map[string]string{"DB_DSN": "x", "COOKIE_SECURE": valor}))
		if err != nil || !c.CookieSecure {
			t.Fatalf("%q: c=%+v err=%v", valor, c, err)
		}
	}
	for _, valor := range []string{"no", "0"} {
		c, err := FromEnv(entorno(map[string]string{"DB_DSN": "x", "COOKIE_SECURE": valor}))
		if err != nil || c.CookieSecure {
			t.Fatalf("%q: c=%+v err=%v", valor, c, err)
		}
	}
	_, err := FromEnv(entorno(map[string]string{"DB_DSN": "x", "COOKIE_SECURE": "quizas"}))
	if err == nil || !strings.Contains(err.Error(), "COOKIE_SECURE") {
		t.Fatalf("error inesperado: %v", err)
	}
}

func TestTrustedProxies(t *testing.T) {
	c, err := FromEnv(entorno(map[string]string{
		"DB_DSN":          "x",
		"TRUSTED_PROXIES": " 192.0.2.10 , 198.51.100.7/24, 2001:db8::1 ",
	}))
	if err != nil {
		t.Fatal(err)
	}
	expect := []netip.Prefix{
		netip.MustParsePrefix("192.0.2.10/32"),
		netip.MustParsePrefix("198.51.100.0/24"),
		netip.MustParsePrefix("2001:db8::1/128"),
	}
	if fmt.Sprint(c.TrustedProxies) != fmt.Sprint(expect) {
		t.Fatalf("prefijos inesperados: %v", c.TrustedProxies)
	}
	_, err = FromEnv(entorno(map[string]string{"DB_DSN": "x", "TRUSTED_PROXIES": "no-ip"}))
	if err == nil || !strings.Contains(err.Error(), "TRUSTED_PROXIES") {
		t.Fatalf("error inesperado: %v", err)
	}
}

func TestRedPropia(t *testing.T) {
	red := func(s string) net.Addr {
		ip, n, err := net.ParseCIDR(s)
		if err != nil {
			t.Fatal(err)
		}
		return &net.IPNet{IP: ip, Mask: n.Mask}
	}
	redes := redesDe([]net.Addr{red("127.0.0.1/8"), red("::1/128"), red("fe80::1/64"), red("172.18.0.3/16")})
	// Un cliente de 172.16.0.0/12 que no está en la red del contenedor no es un proxy.
	if len(redes) != 1 || redes[0] != netip.MustParsePrefix("172.18.0.0/16") {
		t.Fatalf("redes: %v", redes)
	}
	if _, err := FromEnv(entorno(map[string]string{"DB_DSN": "x", "TRUSTED_PROXIES": "red-propia, 192.0.2.10"})); err != nil {
		t.Fatal(err)
	}
}

func TestEnterosInvalidos(t *testing.T) {
	claves := []string{
		"SESSION_IDLE_MINUTES", "SESSION_ABSOLUTE_HOURS", "LOGIN_MAX_FAILS_IP",
		"LOGIN_MAX_FAILS_CORREO_IP", "LOGIN_MAX_FAILS_CORREO", "LOGIN_WINDOW_MINUTES",
	}
	for _, clave := range claves {
		for _, valor := range []string{"0", "-3", "abc"} {
			_, err := FromEnv(entorno(map[string]string{"DB_DSN": "x", clave: valor}))
			if err == nil || !strings.Contains(err.Error(), clave) {
				t.Errorf("%s=%q: error inesperado %v", clave, valor, err)
			}
		}
	}
}

func TestErroresAcumulados(t *testing.T) {
	c, err := FromEnv(entorno(map[string]string{"COOKIE_SECURE": "x", "LOGIN_MAX_FAILS_IP": "0"}))
	if err == nil || !strings.HasPrefix(err.Error(), "configuración inválida") ||
		!strings.Contains(err.Error(), "DB_DSN") || !strings.Contains(err.Error(), "COOKIE_SECURE") ||
		!strings.Contains(err.Error(), "LOGIN_MAX_FAILS_IP") || c.HTTPAddr != "" || c.DBDSN != "" ||
		c.CookieSecure || len(c.TrustedProxies) != 0 || c.SesionInactividad != 0 ||
		c.SesionAbsoluta != 0 || c.LoginMaxFallosIP != 0 || c.LoginMaxFallosCorreoIP != 0 ||
		c.LoginMaxFallosCorreo != 0 || c.LoginVentana != 0 {
		t.Fatalf("config=%+v err=%v", c, err)
	}
}

func TestReglaDuracionesSesion(t *testing.T) {
	base := map[string]string{"DB_DSN": "x", "SESSION_IDLE_MINUTES": "1500", "SESSION_ABSOLUTE_HOURS": "24"}
	_, err := FromEnv(entorno(base))
	if err == nil || !strings.Contains(err.Error(), "SESSION_IDLE_MINUTES no puede superar a SESSION_ABSOLUTE_HOURS") {
		t.Fatalf("error inesperado: %v", err)
	}
	base["SESSION_IDLE_MINUTES"] = "1440"
	if _, err := FromEnv(entorno(base)); err != nil {
		t.Fatal(err)
	}
}

func TestStringOcultaDSN(t *testing.T) {
	c := Config{DBDSN: "postgres://u:secreto@db.test/x"}
	for _, salida := range []string{fmt.Sprint(c), fmt.Sprintf("%v", c), fmt.Sprintf("%+v", c), fmt.Sprintf("%#v", c)} {
		if strings.Contains(salida, "secreto") || !strings.Contains(salida, "[oculto]") {
			t.Errorf("salida no oculta: %s", salida)
		}
	}
}

func TestPublicURL(t *testing.T) {
	for valor, esperado := range map[string]string{"": "", " https://bingo.ejemplo.test/ ": "https://bingo.ejemplo.test",
		"http://192.0.2.5:8080": "http://192.0.2.5:8080"} {
		c, err := FromEnv(entorno(map[string]string{"DB_DSN": "x", "PUBLIC_URL": valor}))
		if err != nil || c.PublicURL != esperado {
			t.Errorf("%q = %q, %v", valor, c.PublicURL, err)
		}
	}
	for _, malo := range []string{"bingo.ejemplo.test", "ftp://x.test", "https://", "https://x.test/?a=1", "https://u:p@x.test",
		"https://" + strings.Repeat("x", 60) + ".test"} {
		if _, err := FromEnv(entorno(map[string]string{"DB_DSN": "x", "PUBLIC_URL": malo})); err == nil {
			t.Errorf("%q debía rechazarse", malo)
		}
	}
}
