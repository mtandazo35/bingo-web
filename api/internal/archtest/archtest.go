// Package archtest hace cumplir por construcción las reglas de arquitectura del
// contrato (docs/contrato.md sección 6), analizando el código fuente.
//
// Regla principal: el SQL SIEMPRE va parametrizado. El texto de una consulta
// debe ser una constante (literal de texto, constante con nombre o suma de
// constantes); nunca el resultado de fmt.Sprintf, de una concatenación con
// variables ni de una variable.
package archtest

import (
	"go/ast"
	"go/parser"
	"go/token"
	"regexp"
	"sort"
	"strconv"
	"strings"
)

// Violacion es un incumplimiento encontrado.
type Violacion struct {
	Archivo string
	Linea   int
	Motivo  string
}

// metodosSQL: método -> posición del argumento con el texto SQL.
var metodosSQL = map[string]int{
	"Query": 0, "QueryRow": 0, "Exec": 0, "Prepare": 0,
	"QueryContext": 1, "QueryRowContext": 1, "ExecContext": 1, "PrepareContext": 1,
}

var reSQLEnTexto = regexp.MustCompile(`(?is)^\s*(select|insert|update|delete|replace)\b`)

// ComprobarFuentes analiza archivos Go (nombre -> contenido) y devuelve las
// violaciones, ordenadas por archivo y línea.
func ComprobarFuentes(fuentes map[string]string) ([]Violacion, error) {
	fset := token.NewFileSet()
	archivos := map[string]*ast.File{}
	consts := map[string]bool{}

	nombres := make([]string, 0, len(fuentes))
	for n := range fuentes {
		nombres = append(nombres, n)
	}
	sort.Strings(nombres)

	for _, nombre := range nombres {
		f, err := parser.ParseFile(fset, nombre, fuentes[nombre], parser.SkipObjectResolution)
		if err != nil {
			return nil, err
		}
		archivos[nombre] = f
		for _, d := range f.Decls {
			if g, ok := d.(*ast.GenDecl); ok && g.Tok == token.CONST {
				for _, s := range g.Specs {
					for _, id := range s.(*ast.ValueSpec).Names {
						consts[id.Name] = true
					}
				}
			}
		}
	}

	var out []Violacion
	for _, nombre := range nombres {
		ast.Inspect(archivos[nombre], func(n ast.Node) bool {
			call, ok := n.(*ast.CallExpr)
			if !ok {
				return true
			}
			sel, ok := call.Fun.(*ast.SelectorExpr)
			if !ok {
				return true
			}
			pos := fset.Position(call.Pos())

			// 1) Métodos de database/sql: el texto de la consulta debe ser constante.
			if idx, esSQL := metodosSQL[sel.Sel.Name]; esSQL && len(call.Args) > idx {
				if !esConstante(call.Args[idx], consts) {
					out = append(out, Violacion{nombre, pos.Line,
						"el SQL de " + sel.Sel.Name + " no es una constante: usa parámetros ($1, $2…) en vez de armar el texto"})
				}
				return true
			}
			// 2) fmt.Sprintf con texto que parece SQL: se está armando una consulta.
			if x, ok := sel.X.(*ast.Ident); ok && x.Name == "fmt" && sel.Sel.Name == "Sprintf" && len(call.Args) > 0 {
				if lit, ok := call.Args[0].(*ast.BasicLit); ok && lit.Kind == token.STRING {
					if txt, err := strconv.Unquote(lit.Value); err == nil && reSQLEnTexto.MatchString(txt) {
						out = append(out, Violacion{nombre, pos.Line,
							"fmt.Sprintf arma SQL: usa parámetros ($1, $2…) en vez de formatear el texto"})
					}
				}
			}
			return true
		})
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Archivo != out[j].Archivo {
			return out[i].Archivo < out[j].Archivo
		}
		return out[i].Linea < out[j].Linea
	})
	return out, nil
}

// esConstante dice si la expresión es un texto constante: literal, constante con
// nombre, paréntesis o suma de constantes.
func esConstante(e ast.Expr, consts map[string]bool) bool {
	switch v := e.(type) {
	case *ast.BasicLit:
		return v.Kind == token.STRING
	case *ast.Ident:
		return consts[v.Name]
	case *ast.ParenExpr:
		return esConstante(v.X, consts)
	case *ast.BinaryExpr:
		return v.Op == token.ADD && esConstante(v.X, consts) && esConstante(v.Y, consts)
	}
	return false
}

// Exento indica si una ruta queda fuera de la regla: la infraestructura de
// pruebas y de migraciones ejecuta SQL dinámico a propósito (nombres de base de
// datos aleatorios, contenido de archivos .sql) y nunca recibe datos del usuario.
func Exento(ruta string) bool {
	ruta = strings.ReplaceAll(ruta, "\\", "/")
	for _, parte := range []string{"/internal/testsupport/", "/internal/migrate/", "/internal/archtest/"} {
		if strings.Contains(ruta, parte) {
			return true
		}
	}
	return false
}
