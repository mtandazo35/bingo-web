package usuarios

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"net/http"
	"slices"
	"unicode/utf8"

	"bingo-web.local/api/internal/auditoria"
	"bingo-web.local/api/internal/authz"
	"bingo-web.local/api/internal/dbx"
	"bingo-web.local/api/internal/httpx"
)

const (
	objetivoRol  = "rol"
	maxNombreRol = 40
	// maxIDRol es el mayor id que cabe en la columna.
	maxIDRol = 32767
)

var (
	// ErrRolFijo protege al rol Administrador.
	ErrRolFijo = errors.New("usuarios: el rol Administrador no se cambia")
	// ErrRolDuplicado indica que otro rol ya tiene ese nombre.
	ErrRolDuplicado = errors.New("usuarios: rol duplicado")
	// ErrRolEnUso indica que hay cuentas, activas o no, con ese rol.
	ErrRolEnUso = errors.New("usuarios: rol en uso")
)

// Rol es un rol con lo que permite.
type Rol struct {
	ID       authz.Rol       `json:"id"`
	Nombre   string          `json:"nombre"`
	Permisos []authz.Permiso `json:"permisos"`
	// Fijo indica que no se puede editar ni eliminar.
	Fijo bool `json:"fijo"`
	// Usuarios cuenta las cuentas con este rol, también las desactivadas.
	Usuarios int64 `json:"usuarios"`
}

// DatosRol es lo que se escribe de un rol.
type DatosRol struct {
	Nombre   string          `json:"nombre"`
	Permisos []authz.Permiso `json:"permisos"`
}

func (d *DatosRol) revisar() error {
	campos := map[string]string{}
	d.Nombre = limpiar(d.Nombre)
	if n := utf8.RuneCountInString(d.Nombre); n == 0 {
		campos["nombre"] = "El nombre es obligatorio."
	} else if n > maxNombreRol {
		campos["nombre"] = fmt.Sprintf("Máximo %d caracteres (llevas %d).", maxNombreRol, n)
	}
	if len(d.Permisos) == 0 {
		campos["permisos"] = "Elige al menos un permiso."
	}
	for _, p := range d.Permisos {
		if !authz.Asignable(p) {
			campos["permisos"] = "Hay un permiso que no se puede dar a un rol."
		}
	}
	// Se guarda lo que de verdad permite, con «ver» incluido.
	d.Permisos = authz.Efectivos(0, d.Permisos)
	return resultado(campos)
}

func escanearRol(f interface{ Scan(...any) error }) (Rol, error) {
	var r Rol
	var permisos string
	err := f.Scan(&r.ID, &r.Nombre, &permisos, &r.Usuarios)
	if errors.Is(err, sql.ErrNoRows) {
		return r, ErrNoExiste
	}
	r.Permisos, r.Fijo = authz.Efectivos(r.ID, authz.Leer(permisos)), r.ID == authz.RolAdministrador
	return r, err
}

// Roles devuelve todos los roles, primero el Administrador.
func (s *Service) Roles(ctx context.Context, a Actor) ([]Rol, error) {
	if err := a.exigirGestion(); err != nil {
		return nil, err
	}
	filas, err := s.db.QueryContext(ctx, sqlListarRoles)
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	roles := []Rol{}
	for filas.Next() {
		r, err := escanearRol(filas)
		if err != nil {
			return nil, err
		}
		roles = append(roles, r)
	}
	return roles, filas.Err()
}

func auditarRol(ctx context.Context, tx *sql.Tx, a Actor, accion string, id authz.Rol, detalle any) error {
	return auditoria.Registrar(ctx, tx, auditoria.Evento{
		ActorID: a.ID, IP: a.IP, Accion: accion, ObjetivoTipo: objetivoRol, ObjetivoID: int64(id), Detalle: detalle,
	})
}

func traducirRol(err error) error {
	switch {
	case dbx.EsClaveDuplicada(err):
		return ErrRolDuplicado
	case dbx.EsViolacionClaveForanea(err):
		return ErrRolEnUso
	}
	return err
}

// CrearRol da de alta un rol.
func (s *Service) CrearRol(ctx context.Context, a Actor, in DatosRol) (Rol, error) {
	if err := a.exigirGestion(); err != nil {
		return Rol{}, err
	}
	if err := in.revisar(); err != nil {
		return Rol{}, err
	}
	var final Rol
	err := dbx.ConTx(ctx, s.db, func(tx *sql.Tx) error {
		var id authz.Rol
		if err := tx.QueryRowContext(ctx, sqlInsertarRol, in.Nombre, authz.Escribir(in.Permisos)).Scan(&id); err != nil {
			return traducirRol(err)
		}
		if err := auditarRol(ctx, tx, a, "rol_creado", id, map[string]any{"nombre": in.Nombre, "permisos": in.Permisos}); err != nil {
			return err
		}
		var err error
		final, err = escanearRol(tx.QueryRowContext(ctx, sqlLeerRol, int(id)))
		return err
	})
	return final, err
}

// cambiarRol ejecuta fn con el rol bloqueado. El Administrador no se toca.
func (s *Service) cambiarRol(ctx context.Context, a Actor, id int64, fn func(tx *sql.Tx, actual Rol) error) error {
	if err := a.exigirGestion(); err != nil {
		return err
	}
	if id == int64(authz.RolAdministrador) {
		return ErrRolFijo
	}
	if id > maxIDRol {
		return ErrNoExiste
	}
	return dbx.ConTx(ctx, s.db, func(tx *sql.Tx) error {
		actual, err := escanearRol(tx.QueryRowContext(ctx, sqlBloquearRol, id))
		if err != nil {
			return err
		}
		return fn(tx, actual)
	})
}

// EditarRol cambia el nombre y los permisos. Vale en la siguiente petición de quien lo tenga: no cierra sesiones.
func (s *Service) EditarRol(ctx context.Context, a Actor, id int64, in DatosRol) (Rol, error) {
	if err := a.exigirGestion(); err != nil {
		return Rol{}, err
	}
	if err := in.revisar(); err != nil {
		return Rol{}, err
	}
	var final Rol
	err := s.cambiarRol(ctx, a, id, func(tx *sql.Tx, actual Rol) error {
		cambios := map[string]auditoria.Cambio{}
		if actual.Nombre != in.Nombre {
			cambios["nombre"] = auditoria.Cambio{Antes: actual.Nombre, Despues: in.Nombre}
		}
		if !slices.Equal(actual.Permisos, in.Permisos) {
			cambios["permisos"] = auditoria.Cambio{Antes: actual.Permisos, Despues: in.Permisos}
		}
		if len(cambios) > 0 {
			if _, err := tx.ExecContext(ctx, sqlActualizarRol, id, in.Nombre, authz.Escribir(in.Permisos)); err != nil {
				return traducirRol(err)
			}
			if err := auditarRol(ctx, tx, a, "rol_editado", actual.ID, map[string]any{"nombre": in.Nombre, "cambios": cambios}); err != nil {
				return err
			}
		}
		var err error
		final, err = escanearRol(tx.QueryRowContext(ctx, sqlLeerRol, id))
		return err
	})
	return final, err
}

// EliminarRol borra un rol que nadie tiene. La clave foránea decide, también si lo asignan a la vez.
func (s *Service) EliminarRol(ctx context.Context, a Actor, id int64) error {
	return s.cambiarRol(ctx, a, id, func(tx *sql.Tx, actual Rol) error {
		if _, err := tx.ExecContext(ctx, sqlEliminarRol, id); err != nil {
			return traducirRol(err)
		}
		return auditarRol(ctx, tx, a, "rol_eliminado", actual.ID, map[string]any{"nombre": actual.Nombre})
	})
}

func (h *Handler) roles(w http.ResponseWriter, r *http.Request) {
	items, err := h.svc.Roles(r.Context(), h.actor(r))
	h.responder(w, r, http.StatusOK, map[string]any{"items": items}, err)
}

func (h *Handler) crearRol(w http.ResponseWriter, r *http.Request) {
	var in DatosRol
	if !httpx.DecodeJSON(w, r, &in) {
		return
	}
	rol, err := h.svc.CrearRol(r.Context(), h.actor(r), in)
	h.responder(w, r, http.StatusCreated, rol, err)
}

func (h *Handler) editarRol(w http.ResponseWriter, r *http.Request, id int64) {
	var in DatosRol
	if !httpx.DecodeJSON(w, r, &in) {
		return
	}
	rol, err := h.svc.EditarRol(r.Context(), h.actor(r), id, in)
	h.responder(w, r, http.StatusOK, rol, err)
}

func (h *Handler) eliminarRol(w http.ResponseWriter, r *http.Request, id int64) {
	h.responder(w, r, 0, nil, h.svc.EliminarRol(r.Context(), h.actor(r), id))
}
