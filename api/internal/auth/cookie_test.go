package auth

import (
	"net/http"
	"testing"
	"time"

	"bingo-web.local/api/internal/config"
)

func TestCookiesSesion(t *testing.T) {
	ahora := time.Date(2026, 1, 2, 3, 4, 5, 0, time.UTC)
	for _, secure := range []bool{false, true} {
		s := NewService(nil, config.Config{CookieSecure: secure})
		s.ahora = func() time.Time { return ahora }
		expira := ahora.Add(time.Hour)
		c := s.CookieDeSesion("token", expira)
		if c.Name != NombreCookie || c.Value != "token" || c.Path != "/" || !c.HttpOnly ||
			c.Secure != secure || c.SameSite != http.SameSiteLaxMode || c.MaxAge != 3600 ||
			!c.Expires.Equal(expira) {
			t.Fatalf("cookie incorrecta: %+v", c)
		}
		b := s.CookieBorrada()
		if b.Name != NombreCookie || b.Value != "" || b.MaxAge != -1 || !b.Expires.Equal(time.Unix(0, 0)) ||
			b.Path != "/" || !b.HttpOnly || b.Secure != secure || b.SameSite != http.SameSiteLaxMode {
			t.Fatalf("cookie borrada incorrecta: %+v", b)
		}
		if s.CookieDeSesion("token", ahora).MaxAge != 1 {
			t.Fatal("MaxAge mínimo incorrecto")
		}
	}
}
