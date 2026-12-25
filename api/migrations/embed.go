// Package migrations embebe los archivos SQL de migración de la aplicación.
package migrations

import "embed"

// FS contiene las migraciones (*.sql), aplicadas por internal/migrate al arrancar.
//
//go:embed *.sql
var FS embed.FS
