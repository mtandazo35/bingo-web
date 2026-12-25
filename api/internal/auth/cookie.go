package auth

import (
	"net/http"
	"time"
)

// CookieDeSesion construye la cookie que transporta el token de sesión.
func (s *Service) CookieDeSesion(token string, expira time.Time) *http.Cookie {
	segundos := int(expira.Sub(s.ahoraUTC()) / time.Second)
	if segundos < 1 {
		segundos = 1
	}
	return &http.Cookie{
		Name:     NombreCookie,
		Value:    token,
		Path:     "/",
		HttpOnly: true,
		Secure:   s.cfg.CookieSecure,
		SameSite: http.SameSiteLaxMode,
		Expires:  expira,
		MaxAge:   segundos,
	}
}

// CookieBorrada construye la cookie que elimina la sesión del navegador.
func (s *Service) CookieBorrada() *http.Cookie {
	c := s.CookieDeSesion("", time.Unix(0, 0))
	c.MaxAge = -1
	return c
}
