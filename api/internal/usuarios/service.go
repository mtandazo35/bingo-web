package usuarios

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"

	"bingo-web.local/api/internal/auditoria"
	"bingo-web.local/api/internal/auth"
	"bingo-web.local/api/internal/authz"
	"bingo-web.local/api/internal/dbx"
	"bingo-web.local/api/internal/password"
)

const (
	objetivo        = "usuario"
	maxCambiosClave = 10
	maxEdiciones    = 20
	plazoCierre     = 5 * time.Second
)

// Service contiene las reglas de las cuentas. Las de gestión comprueban el permiso otra vez, además de la ruta.
type Service struct {
	db        *sql.DB
	sesiones  auth.SessionRevoker
	claves    *dbx.Limitador
	ediciones *dbx.Limitador
}

// NewService construye el servicio; sesiones cierra las sesiones de quien pierde el acceso.
func NewService(db *sql.DB, sesiones auth.SessionRevoker) *Service {
	return &Service{
		db: db, sesiones: sesiones,
		claves:    dbx.NuevoLimitador(maxCambiosClave, 15*time.Minute, time.Now),
		ediciones: dbx.NuevoLimitador(maxEdiciones, time.Hour, time.Now),
	}
}

func (a Actor) exigirGestion() error {
	if !authz.Tiene(a.Rol, nil, authz.PermUsuariosGestionar) {
		return ErrSinPermiso
	}
	return nil
}

func escanear(f interface{ Scan(...any) error }) (Usuario, error) {
	var u Usuario
	err := f.Scan(&u.ID, &u.Nombre, &u.Apellido, &u.Correo, &u.Telefono, &u.Direccion, &u.Rol, &u.RolNombre, &u.Activo, &u.CreadoEn)
	if errors.Is(err, sql.ErrNoRows) {
		return u, ErrNoExiste
	}
	u.CreadoEn = u.CreadoEn.UTC()
	return u, err
}

func (u Usuario) datos() Datos {
	return Datos{Correo: u.Correo, Rol: u.Rol, DatosPersonales: DatosPersonales{
		Nombre: u.Nombre, Apellido: u.Apellido, Telefono: u.Telefono, Direccion: u.Direccion}}
}

func auditar(ctx context.Context, tx *sql.Tx, a Actor, accion string, id int64, detalle any) error {
	return auditoria.Registrar(ctx, tx, auditoria.Evento{
		ActorID: a.ID, IP: a.IP, Accion: accion, ObjetivoTipo: objetivo, ObjetivoID: id, Detalle: detalle,
	})
}

// cerrarSesiones corre tras confirmar el cambio y no depende de que el cliente siga conectado.
func (s *Service) cerrarSesiones(ctx context.Context, id, excepto int64, motivo auth.Motivo) error {
	fin, cancelar := context.WithTimeout(context.WithoutCancel(ctx), plazoCierre)
	defer cancelar()
	if err := s.sesiones.RevocarSesionesDeUsuario(fin, id, excepto, motivo); err != nil {
		return fmt.Errorf("cerrar sesiones: %w", err)
	}
	return nil
}

// Listar devuelve una página de usuarios.
func (s *Service) Listar(ctx context.Context, a Actor, f Filtros) (*dbx.Pagina[Usuario], error) {
	if err := a.exigirGestion(); err != nil {
		return nil, err
	}
	patron := "%" + dbx.EscaparLike(f.Texto) + "%"
	var total int64
	if err := s.db.QueryRowContext(ctx, sqlContar, f.Estado, f.Rol, patron).Scan(&total); err != nil {
		return nil, err
	}
	filas, err := s.db.QueryContext(ctx, sqlListar, f.Estado, f.Rol, patron, f.Orden, f.Descendente, f.PageSize,
		dbx.Desplazamiento(f.Page, f.PageSize))
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	var items []Usuario
	for filas.Next() {
		u, err := escanear(filas)
		if err != nil {
			return nil, err
		}
		items = append(items, u)
	}
	if err := filas.Err(); err != nil {
		return nil, err
	}
	return dbx.NuevaPagina(items, f.Page, f.PageSize, total), nil
}

// Leer devuelve un usuario a quien los gestiona.
func (s *Service) Leer(ctx context.Context, a Actor, id int64) (Usuario, error) {
	if err := a.exigirGestion(); err != nil {
		return Usuario{}, err
	}
	return escanear(s.db.QueryRowContext(ctx, sqlLeer, id))
}

// Historial devuelve los cambios registrados de un usuario.
func (s *Service) Historial(ctx context.Context, a Actor, id int64, page, size int) (*auditoria.PaginaHistorial, error) {
	if _, err := s.Leer(ctx, a, id); err != nil {
		return nil, err
	}
	return auditoria.Historial(ctx, s.db, objetivo, id, page, size)
}

// Crear da de alta un usuario activo con su clave inicial.
func (s *Service) Crear(ctx context.Context, a Actor, in Alta) (Usuario, error) {
	if err := a.exigirGestion(); err != nil {
		return Usuario{}, err
	}
	campos := map[string]string{}
	in.Datos.revisar(campos)
	revisarClave(campos, "clave", in.Clave, in.Correo)
	if err := resultado(campos); err != nil {
		return Usuario{}, err
	}
	// El hash es lento: se calcula antes de abrir la transacción.
	hash, err := password.Hash(in.Clave)
	if err != nil {
		return Usuario{}, err
	}
	var u Usuario
	err = dbx.ConTx(ctx, s.db, func(tx *sql.Tx) error {
		var id int64
		if err := tx.QueryRowContext(ctx, sqlInsertar, in.Nombre, in.Apellido, in.Correo, in.Telefono, in.Direccion,
			hash, int(in.Rol)).Scan(&id); err != nil {
			return traducir(err)
		}
		if u, err = escanear(tx.QueryRowContext(ctx, sqlLeer, id)); err != nil {
			return err
		}
		return auditar(ctx, tx, a, "usuario_creado", id, map[string]any{"correo": u.Correo, "rol": u.RolNombre})
	})
	return u, err
}

func traducir(err error) error {
	if dbx.EsClaveDuplicada(err) {
		return ErrCorreoDuplicado
	}
	// La única clave foránea que se escribe es el rol: no existe o lo acaban de eliminar.
	if dbx.EsViolacionClaveForanea(err) {
		return &ErrValidacion{Campos: map[string]string{"rol": "Ese rol ya no existe. Elige otro."}}
	}
	return err
}

// cambiar ejecuta fn con el usuario bloqueado. ultimo dice si es el único administrador activo.
func (s *Service) cambiar(
	ctx context.Context, id int64, fn func(tx *sql.Tx, actual Usuario, ultimo bool) error,
) (Usuario, error) {
	var final Usuario
	err := dbx.ConTx(ctx, s.db, func(tx *sql.Tx) error {
		administradores, err := bloquearAdministradores(ctx, tx)
		if err != nil {
			return err
		}
		actual, err := escanear(tx.QueryRowContext(ctx, sqlBloquear, id))
		if err != nil {
			return err
		}
		ultimo := len(administradores) == 1 && administradores[0] == id
		if err := fn(tx, actual, ultimo); err != nil {
			return err
		}
		final, err = escanear(tx.QueryRowContext(ctx, sqlLeer, id))
		return err
	})
	return final, err
}

func bloquearAdministradores(ctx context.Context, tx *sql.Tx) ([]int64, error) {
	filas, err := tx.QueryContext(ctx, sqlBloquearAdministradores, int(authz.RolAdministrador))
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	var ids []int64
	for filas.Next() {
		var id int64
		if err := filas.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, filas.Err()
}

// guardar escribe los datos nuevos y audita solo lo que cambió.
func guardar(ctx context.Context, tx *sql.Tx, a Actor, accion string, actual Usuario, nuevo Datos) error {
	antes := actual.datos()
	if antes == nuevo {
		return nil
	}
	if _, err := tx.ExecContext(ctx, sqlActualizar, actual.ID, nuevo.Nombre, nuevo.Apellido, nuevo.Correo,
		nuevo.Telefono, nuevo.Direccion, int(nuevo.Rol)); err != nil {
		return traducir(err)
	}
	cambios := map[string]auditoria.Cambio{}
	for _, c := range []struct{ campo, antes, despues string }{
		{"nombre", antes.Nombre, nuevo.Nombre}, {"apellido", antes.Apellido, nuevo.Apellido},
		{"correo", antes.Correo, nuevo.Correo}, {"telefono", antes.Telefono, nuevo.Telefono},
		{"direccion", antes.Direccion, nuevo.Direccion},
	} {
		if c.antes != c.despues {
			cambios[c.campo] = auditoria.Cambio{Antes: c.antes, Despues: c.despues}
		}
	}
	if len(cambios) > 0 {
		if err := auditar(ctx, tx, a, accion, actual.ID, map[string]any{"cambios": cambios}); err != nil {
			return err
		}
	}
	if antes.Rol == nuevo.Rol {
		return nil
	}
	final, err := escanear(tx.QueryRowContext(ctx, sqlLeer, actual.ID))
	if err != nil {
		return err
	}
	return auditar(ctx, tx, a, "usuario_rol_cambiado", actual.ID, map[string]any{"cambios": map[string]auditoria.Cambio{
		"rol": {Antes: actual.RolNombre, Despues: final.RolNombre}}})
}

// Editar cambia los datos y el rol. No cierra sesiones: el rol se lee en cada petición.
func (s *Service) Editar(ctx context.Context, a Actor, id int64, in Datos) (Usuario, error) {
	if err := a.exigirGestion(); err != nil {
		return Usuario{}, err
	}
	campos := map[string]string{}
	in.revisar(campos)
	if err := resultado(campos); err != nil {
		return Usuario{}, err
	}
	return s.cambiar(ctx, id, func(tx *sql.Tx, actual Usuario, ultimo bool) error {
		if ultimo && in.Rol != authz.RolAdministrador {
			return ErrUltimoAdministrador
		}
		return guardar(ctx, tx, a, "usuario_editado", actual, in)
	})
}

// Activar desactiva o restaura. Es idempotente y siempre cierra las sesiones del usuario: así un reintento completa
// un cierre que falló, y una sesión antigua no revive al restaurar.
func (s *Service) Activar(ctx context.Context, a Actor, id int64, activo bool) (Usuario, error) {
	if err := a.exigirGestion(); err != nil {
		return Usuario{}, err
	}
	if !activo && id == a.ID {
		return Usuario{}, ErrAutoDesactivacion
	}
	// Al restaurar se cierran ANTES de activar: si un cierre anterior falló, no hay un instante en que revivan.
	if activo {
		if err := s.cerrarSesiones(ctx, id, 0, auth.MotivoCuentaDesactivada); err != nil {
			return Usuario{}, err
		}
	}
	u, err := s.cambiar(ctx, id, func(tx *sql.Tx, actual Usuario, ultimo bool) error {
		if actual.Activo == activo {
			return nil
		}
		if ultimo {
			return ErrUltimoAdministrador
		}
		if _, err := tx.ExecContext(ctx, sqlActivar, id, activo); err != nil {
			return err
		}
		accion := "usuario_desactivado"
		if activo {
			accion = "usuario_restaurado"
		}
		return auditar(ctx, tx, a, accion, id, nil)
	})
	if err != nil || activo {
		return u, err
	}
	return u, s.cerrarSesiones(ctx, id, 0, auth.MotivoCuentaDesactivada)
}

// FijarClave pone una clave nueva a un usuario y cierra todas sus sesiones.
func (s *Service) FijarClave(ctx context.Context, a Actor, id int64, clave string) error {
	if err := a.exigirGestion(); err != nil {
		return err
	}
	// Primero el formato (422) y después la existencia (404), como en el resto de la API.
	for _, conCorreo := range []bool{false, true} {
		correo := ""
		if conCorreo {
			u, err := s.Leer(ctx, a, id)
			if err != nil {
				return err
			}
			correo = u.Correo
		}
		campos := map[string]string{}
		revisarClave(campos, "clave", clave, correo)
		if err := resultado(campos); err != nil {
			return err
		}
	}
	hash, err := password.Hash(clave)
	if err != nil {
		return err
	}
	err = dbx.ConTx(ctx, s.db, func(tx *sql.Tx) error {
		if _, err := tx.ExecContext(ctx, sqlPonerClave, id, hash); err != nil {
			return err
		}
		return auditar(ctx, tx, a, "usuario_clave_fijada", id, nil)
	})
	if err != nil {
		return err
	}
	return s.cerrarSesiones(ctx, id, 0, auth.MotivoClaveFijada)
}

// Perfil devuelve la cuenta de quien pregunta.
func (s *Service) Perfil(ctx context.Context, a Actor) (Usuario, error) {
	return escanear(s.db.QueryRowContext(ctx, sqlLeer, a.ID))
}

// EditarPerfil cambia los datos personales propios; nunca el correo, el rol ni el estado.
func (s *Service) EditarPerfil(ctx context.Context, a Actor, in DatosPersonales) (Usuario, error) {
	campos := map[string]string{}
	in.revisar(campos)
	if err := resultado(campos); err != nil {
		return Usuario{}, err
	}
	if ok, espera := s.ediciones.Reservar(a.ID); !ok {
		return Usuario{}, &ErrLimite{Segundos: espera}
	}
	var u Usuario
	err := dbx.ConTx(ctx, s.db, func(tx *sql.Tx) error {
		actual, err := escanear(tx.QueryRowContext(ctx, sqlBloquear, a.ID))
		if err != nil {
			return err
		}
		nuevo := actual.datos()
		nuevo.DatosPersonales = in
		if err := guardar(ctx, tx, a, "perfil_editado", actual, nuevo); err != nil {
			return err
		}
		u, err = escanear(tx.QueryRowContext(ctx, sqlLeer, a.ID))
		return err
	})
	return u, err
}

// CambiarClave cambia la clave propia comprobando la actual y cierra las demás sesiones.
func (s *Service) CambiarClave(ctx context.Context, a Actor, actual, nueva string) error {
	u, err := s.Perfil(ctx, a)
	if err != nil {
		return err
	}
	campos := map[string]string{}
	if actual == "" {
		campos["clave_actual"] = "Escribe tu contraseña actual."
	}
	revisarClave(campos, "clave_nueva", nueva, u.Correo)
	if err := resultado(campos); err != nil {
		return err
	}
	if ok, espera := s.claves.Reservar(a.ID); !ok {
		return &ErrLimite{Segundos: espera}
	}
	incorrecta := &ErrValidacion{Campos: map[string]string{"clave_actual": "La contraseña actual no es correcta."}}
	var vigente string
	if err := s.db.QueryRowContext(ctx, sqlLeerClave, a.ID).Scan(&vigente); err != nil {
		return err
	}
	if !password.Verify(vigente, actual) {
		return incorrecta
	}
	hash, err := password.Hash(nueva)
	if err != nil {
		return err
	}
	err = dbx.ConTx(ctx, s.db, func(tx *sql.Tx) error {
		r, err := tx.ExecContext(ctx, sqlCambiarClave, a.ID, hash, vigente)
		if err != nil {
			return err
		}
		if n, err := r.RowsAffected(); err != nil {
			return err
		} else if n == 0 {
			return incorrecta
		}
		return auditar(ctx, tx, a, "perfil_clave_cambiada", a.ID, nil)
	})
	if err != nil {
		return err
	}
	return s.cerrarSesiones(ctx, a.ID, a.SesionID, auth.MotivoClaveCambiada)
}
