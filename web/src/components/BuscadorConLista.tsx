/**
 * Un selector con búsqueda en el servidor (patrón «combobox» de ARIA con lista): un campo de texto, y debajo la
 * lista de resultados donde se elige con el puntero, el dedo o el teclado. Lo usan los selectores con búsqueda
 * de los módulos (una persona, un producto…) cuando el catálogo es demasiado grande para un `<select>`.
 *
 *  - No consulta hasta que hay `minimo` caracteres (el servidor respondería 422); los estados «buscando», «sin
 *    resultados» y «error con reintento» se dicen con texto, y un lector de pantalla oye cuántos resultados hay
 *    (`role="status"`).
 *  - Teclado: ↓ ↑ mueven la opción activa, Intro elige, Esc cierra la lista. Intro NUNCA envía el formulario
 *    desde este campo.
 *  - La lista va en el flujo de la página (no flota sobre el resto): no se recorta ni tapa nada en pantallas
 *    angostas. Las opciones miden al menos 44 px en pantallas táctiles.
 *  - Una opción puede estar deshabilitada (se ve, con su motivo en el texto, pero no se elige).
 *
 * Todo texto del servidor se pinta como TEXTO.
 */
import { useId, useState, type KeyboardEvent, type ReactNode, type Ref } from 'react'
import { Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { textoDeError } from '@/lib/errores'
import { cn } from '@/lib/utils'

export interface OpcionDeBusqueda {
  clave: string | number
  contenido: ReactNode
  /** Si la opción no se puede elegir. El motivo va dentro de `contenido`. */
  deshabilitada?: boolean
}

export interface ConsultaDeBusqueda<T> {
  items: readonly T[] | undefined
  /** Hay una consulta en curso. */
  cargando: boolean
  error: unknown
  reintentar: () => void
}

interface BuscadorConListaProps<T> {
  etiqueta: string
  ayuda: string
  placeholder: string
  texto: string
  alCambiarTexto: (texto: string) => void
  /** Mínimo de caracteres para consultar al servidor. */
  minimo: number
  /** `true` mientras lo escrito aún no es lo que se consultó (hay una pausa antes de pedir). */
  pendiente: boolean
  consulta: ConsultaDeBusqueda<T>
  aOpcion: (item: T) => OpcionDeBusqueda
  alElegir: (item: T) => void
  mensajeSinResultados: string
  invalido?: boolean
  /** Ids de los elementos que describen el campo (un error, una ayuda de fuera). */
  describedBy?: string
  inputRef?: Ref<HTMLInputElement>
  /** Se llama al salir del campo (para marcar el campo como tocado en un formulario). */
  alSalir?: () => void
  requerido?: boolean
}

export function BuscadorConLista<T>({
  etiqueta,
  ayuda,
  placeholder,
  texto,
  alCambiarTexto,
  minimo,
  pendiente,
  consulta,
  aOpcion,
  alElegir,
  mensajeSinResultados,
  invalido = false,
  describedBy,
  inputRef,
  alSalir,
  requerido = false,
}: BuscadorConListaProps<T>) {
  const base = useId()
  const idEntrada = `${base}-entrada`
  const idLista = `${base}-lista`
  const idAyuda = `${base}-ayuda`
  const [abierto, setAbierto] = useState(false)
  const [activo, setActivo] = useState(-1)

  const largo = Array.from(texto.trim()).length
  const puedeConsultar = largo >= minimo
  const visible = abierto && puedeConsultar
  const opciones = consulta.items === undefined ? [] : consulta.items.map((item) => ({ item, opcion: aOpcion(item) }))
  const buscando = pendiente || consulta.cargando
  const hayError = consulta.error !== undefined && consulta.error !== null && !buscando
  const sinResultados = !buscando && !hayError && consulta.items !== undefined && opciones.length === 0

  function elegir(indice: number) {
    const entrada = opciones[indice]
    if (entrada === undefined || entrada.opcion.deshabilitada === true) return
    alElegir(entrada.item)
    setAbierto(false)
    setActivo(-1)
  }

  function alPulsar(evento: KeyboardEvent<HTMLInputElement>) {
    if (evento.key === 'Enter') {
      // Intro en un campo de búsqueda elige la opción activa; nunca envía el formulario entero.
      evento.preventDefault()
      if (visible && activo >= 0) elegir(activo)
      return
    }
    if (evento.key === 'Escape') {
      if (visible) evento.stopPropagation()
      setAbierto(false)
      setActivo(-1)
      return
    }
    if (evento.key === 'ArrowDown' || evento.key === 'ArrowUp') {
      if (!puedeConsultar || opciones.length === 0) return
      evento.preventDefault()
      setAbierto(true)
      const siguiente = evento.key === 'ArrowDown' ? activo + 1 : activo - 1
      setActivo(Math.max(0, Math.min(opciones.length - 1, siguiente)))
    }
  }

  let estado = ''
  if (visible) {
    if (buscando) estado = 'Buscando…'
    else if (hayError) estado = 'No se pudo buscar.'
    else if (sinResultados) estado = mensajeSinResultados
    else if (consulta.items !== undefined) {
      estado = opciones.length === 1 ? '1 resultado.' : `${String(opciones.length)} resultados.`
    }
  }

  return (
    <div className="grid gap-2">
      <Label htmlFor={idEntrada}>{etiqueta}</Label>
      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          id={idEntrada}
          ref={inputRef}
          type="text"
          role="combobox"
          autoComplete="off"
          spellCheck={false}
          placeholder={placeholder}
          value={texto}
          aria-required={requerido}
          aria-invalid={invalido}
          aria-autocomplete="list"
          aria-expanded={visible}
          aria-controls={idLista}
          aria-activedescendant={visible && activo >= 0 ? `${base}-opcion-${String(activo)}` : undefined}
          aria-describedby={[idAyuda, describedBy].filter((t) => t !== undefined && t !== '').join(' ')}
          className="pl-8 pointer-coarse:h-11"
          onChange={(e) => {
            alCambiarTexto(e.target.value)
            setAbierto(true)
            setActivo(-1)
          }}
          onFocus={() => setAbierto(true)}
          onBlur={() => {
            // Un clic en una opción no llega aquí: su `mousedown` no le quita el foco al campo.
            setAbierto(false)
            alSalir?.()
          }}
          onKeyDown={alPulsar}
        />
      </div>
      <p id={idAyuda} className="text-sm text-muted-foreground">
        {ayuda}
      </p>
      <p role="status" className="sr-only">
        {estado}
      </p>

      {visible && (
        <div className="rounded-lg border bg-popover text-popover-foreground">
          {buscando && <p className="px-3 py-2 text-sm text-muted-foreground">Buscando…</p>}
          {hayError && (
            <div
              role="alert"
              className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm text-destructive"
            >
              <span>{textoDeError(consulta.error)}</span>
              <Button
                type="button"
                variant="link"
                size="sm"
                className="h-auto p-0 pointer-coarse:min-h-11"
                onMouseDown={(e) => e.preventDefault()}
                onClick={consulta.reintentar}
              >
                Reintentar
              </Button>
            </div>
          )}
          {sinResultados && <p className="px-3 py-2 text-sm text-muted-foreground">{mensajeSinResultados}</p>}
          <ul
            id={idLista}
            role="listbox"
            aria-label={`Resultados de ${etiqueta.toLowerCase()}`}
            className={cn('max-h-72 overflow-y-auto', (buscando || hayError || opciones.length === 0) && 'hidden')}
          >
            {opciones.map(({ opcion }, indice) => (
              <li
                key={opcion.clave}
                id={`${base}-opcion-${String(indice)}`}
                role="option"
                aria-selected={indice === activo}
                aria-disabled={opcion.deshabilitada === true}
                className={cn(
                  'flex min-h-10 cursor-pointer flex-col justify-center gap-0.5 border-b px-3 py-2 text-sm',
                  'last:border-b-0 pointer-coarse:min-h-11',
                  indice === activo && 'bg-accent text-accent-foreground',
                  opcion.deshabilitada === true && 'cursor-not-allowed text-muted-foreground',
                )}
                // El clic no debe robar el foco al campo (la lista se cerraría antes de elegir).
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => elegir(indice)}
              >
                {opcion.contenido}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
