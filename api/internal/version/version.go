// Package version dice qué versión corre. Los valores los pone la construcción (api/Dockerfile).
package version

var (
	// Version es la etiqueta publicada, o «desarrollo».
	Version = "desarrollo"
	// Commit es el commit completo; vacío en desarrollo.
	Commit = ""
	// Fecha es la del commit (RFC 3339); vacía en desarrollo.
	Fecha = ""
)
