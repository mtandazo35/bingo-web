/**
 * Buscador de la lista con *debounce*: el texto se envía a la URL (y de ahí al servidor) cuando la persona
 * deja de teclear ~300 ms, o al pulsar Intro, no una vez por tecla.
 *
 * El campo es local para que teclear nunca espere a la red. Si el valor de la URL cambia por otra vía
 * (p. ej. «Limpiar filtros» o el botón Atrás), el campo lo sigue.
 */
import { useEffect, useEffectEvent, useId, useState } from 'react'
import { Search } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export const RETARDO_BUSQUEDA_MS = 300

interface BuscadorListaProps {
  /** Valor actual en la URL. */
  valor: string
  alBuscar: (texto: string) => void
  /** Etiqueta accesible (oculta a la vista) del campo: «Buscar usuarios». */
  etiqueta: string
  /** Pista dentro del campo: «Buscar por nombre o correo». */
  placeholder: string
  retardoMs?: number
}

export function BuscadorLista({
  valor,
  alBuscar,
  etiqueta,
  placeholder,
  retardoMs = RETARDO_BUSQUEDA_MS,
}: BuscadorListaProps) {
  const id = useId()
  const [texto, setTexto] = useState(valor)
  // Último texto que ESTE campo envió (o que recibió de la URL): distingue un cambio
  // propio —que no debe pisar lo que se sigue tecleando— de uno externo.
  const [enviado, setEnviado] = useState(valor)
  const [valorPrevio, setValorPrevio] = useState(valor)

  if (valor !== valorPrevio) {
    setValorPrevio(valor)
    if (valor !== enviado) {
      setTexto(valor)
      setEnviado(valor)
    }
  }

  function enviar(limpio: string) {
    setEnviado(limpio)
    alBuscar(limpio)
  }

  const enviarTrasPausa = useEffectEvent((limpio: string) => enviar(limpio))

  useEffect(() => {
    const limpio = texto.trim()
    if (limpio === enviado) return
    const temporizador = setTimeout(() => enviarTrasPausa(limpio), retardoMs)
    return () => clearTimeout(temporizador)
  }, [texto, enviado, retardoMs])

  return (
    <form
      role="search"
      className="relative"
      onSubmit={(evento) => {
        evento.preventDefault()
        const limpio = texto.trim()
        if (limpio !== enviado) enviar(limpio)
      }}
    >
      <Label htmlFor={id} className="sr-only">
        {etiqueta}
      </Label>
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        id={id}
        type="search"
        value={texto}
        onChange={(evento) => setTexto(evento.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        maxLength={100}
        className="pl-8 pointer-coarse:h-11"
      />
    </form>
  )
}
