import { ConfirmarEliminarDialog } from '@/components/ConfirmarEliminarDialog'
import { eliminarEvento } from './api'
import { useRefrescarEventos } from './hooks'
import type { Evento } from './tipos'

/** Con hojas generadas hay que escribir el título: puede que ya estén vendidas. */
export function EliminarBingoDialog({ evento, alEliminar, alCerrar }: { evento: Evento; alEliminar?: () => void; alCerrar: () => void }) {
  const refrescar = useRefrescarEventos()
  const conHojas = evento.hojas > 0
  return (
    <ConfirmarEliminarDialog
      titulo={`¿Eliminar «${evento.titulo}»?`}
      descripcion={conHojas
        ? `Se borrarán también sus ${evento.hojas.toLocaleString('es')} hojas y sus jugadas. No se podrán reimprimir ni comprobar. No se puede deshacer.`
        : 'No se puede deshacer.'}
      textoAConfirmar={conHojas ? evento.titulo : undefined}
      etiquetaDelTexto="Para confirmar, escribe el título del bingo"
      eliminar={async () => {
        await eliminarEvento(evento.id)
        await refrescar()
        alEliminar?.()
      }}
      textoExito="Bingo eliminado."
      alCerrar={alCerrar}
    />
  )
}
