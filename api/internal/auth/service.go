package auth

import (
	"context"
	"database/sql"
	"errors"
	"log/slog"
	"net/http"
	"runtime"
	"sync/atomic"
	"time"

	"bingo-web.local/api/internal/authz"
	"bingo-web.local/api/internal/config"
	"bingo-web.local/api/internal/dbx"
	"bingo-web.local/api/internal/password"
)

// NombreCookie es el nombre de la cookie de sesión.
const NombreCookie = "bingo_web_sid"

// intervaloActualizarUso: ultimo_uso se escribe como máximo una vez por minuto.
const intervaloActualizarUso = time.Minute

// Service autentica y revoca sesiones guardadas en la base.
type Service struct {
	db             *sql.DB
	cfg            config.Config
	log            *slog.Logger
	ahora          func() time.Time
	verificar      func(hash, raw string) bool // password.Verify; las pruebas lo envuelven para contar
	falsos         *cacheFalsos                // hashes falsos por coste (costes.go)
	bcryptSem      chan struct{}               // capacidad 2 × runtime.NumCPU()
	esperando      atomic.Int64
	factorCola     int           // FactorColaBcrypt
	plazoHueco     time.Duration // PlazoEsperaBcrypt
	alEsperarHueco func()        // solo pruebas
}

// NewService construye el servicio de autenticación.
func NewService(db *sql.DB, cfg config.Config) *Service {
	s := &Service{
		db:         db,
		cfg:        conDefectos(cfg),
		log:        slog.Default(),
		ahora:      time.Now,
		verificar:  password.Verify,
		falsos:     nuevaCacheFalsos(),
		bcryptSem:  make(chan struct{}, 2*runtime.NumCPU()),
		factorCola: FactorColaBcrypt,
		plazoHueco: PlazoEsperaBcrypt,
	}
	s.falsos.precalentar(password.Cost)
	return s
}

// ConLogger sustituye el registro de eventos si el logger no es nil.
func (s *Service) ConLogger(l *slog.Logger) *Service {
	if l != nil {
		s.log = l
	}
	return s
}

// conDefectos rellena los valores que no se han configurado.
func conDefectos(c config.Config) config.Config {
	if c.SesionInactividad == 0 {
		c.SesionInactividad = 8 * time.Hour
	}
	if c.SesionAbsoluta == 0 {
		c.SesionAbsoluta = 24 * time.Hour
	}
	if c.LoginMaxFallosIP == 0 {
		c.LoginMaxFallosIP = 20
	}
	if c.LoginMaxFallosCorreoIP == 0 {
		c.LoginMaxFallosCorreoIP = 10
	}
	if c.LoginMaxFallosCorreo == 0 {
		c.LoginMaxFallosCorreo = 50
	}
	if c.LoginVentana == 0 {
		c.LoginVentana = 15 * time.Minute
	}
	return c
}

func (s *Service) ahoraUTC() time.Time {
	return s.ahora().UTC().Truncate(time.Microsecond)
}

// Autenticar consulta la sesión y el rol actual a partir de la cookie.
func (s *Service) Autenticar(r *http.Request) (*Principal, error) {
	c, err := r.Cookie(NombreCookie)
	if err != nil {
		return nil, ErrNoAutenticado
	}
	hash, ok := hashDeToken(c.Value)
	if !ok {
		return nil, ErrNoAutenticado
	}
	ahora := s.ahoraUTC()
	var p Principal
	var rol int
	var tocar bool
	err = s.db.QueryRowContext(r.Context(),
		`SELECT s.id, u.id, u.correo, u.nombre, u.apellido, u.rol, s.ultimo_uso <= $1
		 FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id
		 WHERE s.token_hash = $2 AND s.revocada_en IS NULL AND s.expira_en > $3
		 AND s.ultimo_uso > $4 AND u.activo`,
		ahora.Add(-intervaloActualizarUso), hash, ahora, ahora.Add(-s.cfg.SesionInactividad),
	).Scan(&p.SesionID, &p.UsuarioID, &p.Correo, &p.Nombre, &p.Apellido, &rol, &tocar)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNoAutenticado
	}
	if err != nil {
		return nil, err
	}
	p.Rol = authz.Rol(rol)
	if !p.Rol.Valido() {
		return nil, ErrNoAutenticado
	}
	if tocar {
		_, err = s.db.ExecContext(r.Context(),
			"UPDATE sesiones SET ultimo_uso = $1 WHERE id = $2 AND ultimo_uso <= $3",
			ahora, p.SesionID, ahora.Add(-intervaloActualizarUso))
		if err != nil {
			s.log.Warn("no se pudo actualizar el último uso de la sesión", "error", err, "sesion", p.SesionID)
		}
	}
	return &p, nil
}

// RevocarSesionesDeUsuario revoca las sesiones del usuario salvo la indicada.
func (s *Service) RevocarSesionesDeUsuario(ctx context.Context, usuarioID, exceptoSesionID int64) error {
	_, err := s.db.ExecContext(ctx,
		"UPDATE sesiones SET revocada_en = $1 WHERE usuario_id = $2 AND revocada_en IS NULL AND id <> $3",
		s.ahoraUTC(), usuarioID, exceptoSesionID)
	return err
}

// Logout revoca la sesión del token y acepta valores inválidos o ya revocados.
func (s *Service) Logout(ctx context.Context, token string) error {
	hash, ok := hashDeToken(token)
	if !ok {
		return nil
	}
	_, err := s.db.ExecContext(ctx,
		"UPDATE sesiones SET revocada_en = $1 WHERE token_hash = $2 AND revocada_en IS NULL",
		s.ahoraUTC(), hash)
	return err
}

// crearSesion inserta la sesión en el pool o la transacción y devuelve el token en claro.
func (s *Service) crearSesion(
	ctx context.Context, q dbx.Consultador, usuarioID int64, ip, userAgent string,
) (string, error) {
	token, hash, err := nuevoToken()
	if err != nil {
		return "", err
	}
	ahora := s.ahoraUTC()
	_, err = q.ExecContext(ctx,
		`INSERT INTO sesiones (usuario_id, token_hash, creada_en, ultimo_uso, expira_en, ip, user_agent)
		 VALUES ($1, $2, $3, $3, $4, $5, $6)`,
		usuarioID, hash, ahora, ahora.Add(s.cfg.SesionAbsoluta), recortarRunas(ip, maxIP),
		recortarRunas(userAgent, maxUserAgent))
	if err != nil {
		return "", err
	}
	return token, nil
}

var (
	_ Authenticator  = (*Service)(nil)
	_ SessionRevoker = (*Service)(nil)
)
