package auth

import (
	"context"
	"database/sql"
	"errors"
	"time"

	"bingo-web.local/api/internal/authz"
	"bingo-web.local/api/internal/dbx"
)

// ErrCredenciales reúne los fallos de autenticación.
var ErrCredenciales = errors.New("credenciales inválidas")

// ErrBloqueado indica cuánto falta para reintentar.
type ErrBloqueado struct{ ReintentarEn time.Duration }

// Error describe el bloqueo.
func (e *ErrBloqueado) Error() string { return "demasiados intentos fallidos" }

// Segundos redondea la espera hacia arriba, con mínimo de un segundo.
func (e *ErrBloqueado) Segundos() int {
	return max(1, int((e.ReintentarEn+time.Second-1)/time.Second))
}

// ParamsLogin contiene los datos de la solicitud de inicio de sesión.
type ParamsLogin struct{ Correo, Clave, IP, UserAgent, TokenActual string }

// SesionNueva contiene el token y el usuario de la sesión creada.
type SesionNueva struct {
	Token   string
	Expira  time.Time
	Usuario Principal
}

type usuarioLogin struct {
	rolNombre, permisos      string
	id                       int64
	correo, nombre, apellido string
	hash                     string
	activo                   bool
	rol                      int
}

// Login comprueba las credenciales, registra el intento y crea una sesión.
func (s *Service) Login(ctx context.Context, p ParamsLogin) (*SesionNueva, error) {
	correo := recortarRunas(NormalizarCorreo(p.Correo), maxCorreo)
	ip := recortarRunas(p.IP, maxIP)
	ua := recortarRunas(p.UserAgent, maxUserAgent)
	ahora := s.ahoraUTC()
	o := origen{correo: correo, ipClave: claveIP(ip)}
	if s.colaLlena() {
		return nil, ErrServidorOcupado
	}
	id, err := s.reservarIntento(ctx, correo, ip, o.ipClave, ua, ahora)
	if err != nil {
		return nil, err
	}
	liberar := true
	defer func() {
		if liberar {
			if err := s.borrarIntento(ctx, s.db, id); err != nil {
				s.log.Error("fallo al borrar la reserva", "error", err)
			}
		}
	}()
	reglas, err := s.reglasSuperadas(ctx, o, ahora)
	if err != nil {
		return nil, err
	}
	var bloqueadas []regla
	for _, r := range reglas {
		n, err := s.contar(ctx, r, o, s.periodoDe(ahora))
		if err != nil {
			return nil, err
		}
		if n > s.maximo(r) {
			bloqueadas = append(bloqueadas, r)
		}
	}
	if len(bloqueadas) != 0 {
		if err := s.borrarIntento(ctx, s.db, id); err != nil {
			return nil, err
		}
		liberar = false
		espera, err := s.esperaHasta(ctx, bloqueadas, o, ahora)
		if err != nil {
			return nil, err
		}
		return nil, &ErrBloqueado{ReintentarEn: espera}
	}
	if err := s.adquirirBcrypt(ctx); err != nil {
		return nil, ErrServidorOcupado
	}
	u, existe, err := s.buscarUsuario(ctx, correo)
	if err != nil {
		s.soltarBcrypt()
		return nil, err
	}
	claveOK := s.comprobarClave(existe, u.hash, p.Clave)
	s.soltarBcrypt()
	resultado := "ok"
	switch {
	case !existe:
		resultado = "usuario_inexistente"
	case !claveOK:
		resultado = "clave_incorrecta"
	case !u.activo:
		resultado = "inactivo"
	}
	if resultado != "ok" {
		liberar = false
		if err := s.cerrarIntento(ctx, s.db, id, u.id, correo, resultado); err != nil {
			return nil, err
		}
		return nil, ErrCredenciales
	}
	var token string
	var fresco usuarioLogin
	motivo := ""
	err = dbx.ConTx(ctx, s.db, func(tx *sql.Tx) error {
		var hay bool
		var err error
		fresco, hay, err = s.releerUsuario(ctx, tx, u.id)
		if err != nil {
			return err
		}
		switch {
		case !hay:
			motivo = "usuario_inexistente"
		case fresco.hash != u.hash:
			motivo = "clave_incorrecta"
		case !fresco.activo:
			motivo = "inactivo"
		}
		if motivo != "" {
			return ErrCredenciales
		}
		token, err = s.crearSesion(ctx, tx, u.id, ip, ua)
		if err != nil {
			return err
		}
		return s.cerrarIntento(ctx, tx, id, u.id, correo, "ok")
	})
	if errors.Is(err, ErrCredenciales) {
		liberar = false
		if err := s.cerrarIntento(ctx, s.db, id, u.id, correo, motivo); err != nil {
			return nil, err
		}
		return nil, ErrCredenciales
	}
	if err != nil {
		return nil, err
	}
	liberar = false
	fin, cancelar := contextoDeCierre(ctx)
	defer cancelar()
	if err := s.revocarToken(fin, p.TokenActual, "sesion_revocada", MotivoNuevoIngreso); err != nil {
		s.log.Error("fallo al revocar la sesión anterior", "error", err)
	}
	return &SesionNueva{Token: token, Expira: ahora.Add(s.cfg.SesionAbsoluta), Usuario: Principal{
		UsuarioID: fresco.id, Correo: fresco.correo, Nombre: fresco.nombre,
		Apellido: fresco.apellido, Rol: authz.Rol(fresco.rol),
		RolNombre: fresco.rolNombre, Permisos: authz.Leer(fresco.permisos),
	}}, nil
}

func (s *Service) buscarUsuario(ctx context.Context, correo string) (usuarioLogin, bool, error) {
	var u usuarioLogin
	err := s.db.QueryRowContext(ctx,
		`SELECT id, correo, nombre, apellido, clave_hash, activo, rol FROM usuarios WHERE correo = $1`, correo,
	).Scan(&u.id, &u.correo, &u.nombre, &u.apellido, &u.hash, &u.activo, &u.rol)
	if errors.Is(err, sql.ErrNoRows) {
		return u, false, nil
	}
	return u, err == nil, err
}

func (s *Service) releerUsuario(ctx context.Context, tx *sql.Tx, id int64) (usuarioLogin, bool, error) {
	var u usuarioLogin
	err := tx.QueryRowContext(ctx,
		`SELECT u.id, u.correo, u.nombre, u.apellido, u.clave_hash, u.activo, u.rol, r.nombre,
		 array_to_string(r.permisos, ' ')
		 FROM usuarios u JOIN roles r ON r.id = u.rol WHERE u.id = $1 FOR SHARE OF u`, id,
	).Scan(&u.id, &u.correo, &u.nombre, &u.apellido, &u.hash, &u.activo, &u.rol, &u.rolNombre, &u.permisos)
	if errors.Is(err, sql.ErrNoRows) {
		return u, false, nil
	}
	return u, err == nil, err
}
