/**
 * Confirmación de ELIMINAR (borrado físico) común a los catálogos (docs/contrato.md sección 2.3): el servidor
 * solo elimina un registro desactivado y que nadie usa. Si no, responde 409 y este diálogo lo explica sin
 * cerrarse:
 *
 *  - `<modulo>_en_uso` + `uso`  → «Lo están usando: 2 pedidos, 5 etiquetas» (qué lo usa);
 *  - `<modulo>_activo`          → su mensaje (desactívalo antes de eliminarlo);
 *  - `<modulo>_protegido`, 404, 5xx, sin conexión… → su mensaje.
 *
 * Es `ConfirmarAccionDialog` con una explicación de errores propia: mismo comportamiento (no se cierra hasta
 * que el servidor acepta, botones deshabilitados en curso, foco devuelto).
 *
 * Opcional: `textoAConfirmar` (p. ej. el código de un registro) obliga a escribirlo antes de poder eliminar;
 * sin él, el diálogo se comporta como siempre.
 */
import { ConfirmarAccionDialog } from '@/components/ConfirmarAccionDialog'
import { mensajeDeError } from '@/lib/api'
import { textoDeError } from '@/lib/errores'
import { describirUso, usoDeError, type EtiquetasDeUso } from '@/lib/uso'

interface ConfirmarEliminarDialogProps {
  /** «¿Eliminar el ejemplo “Alfa”?». */
  titulo: string
  /** Por defecto: se borra de forma definitiva y no se puede deshacer. */
  descripcion?: string
  /** Nombre de cada clave de `uso` en singular y plural; sin etiqueta se muestra la clave. */
  etiquetasDeUso?: EtiquetasDeUso
  /** Llama a `DELETE /api/<recurso>/{id}`; lanza `ApiError` si falla. */
  eliminar: () => Promise<unknown>
  /** Aviso de éxito: «Ejemplo eliminado: Alfa.». */
  textoExito: string
  alCerrar: () => void
  devolverFoco?: () => void
  /**
   * Si viene, «Eliminar» queda deshabilitado hasta que se escriba este texto (sin distinguir mayúsculas y
   * recortando espacios): para registros que conviene identificar bien antes de borrarlos, como uno por su
   * código. Sin esta prop no hay campo y el diálogo es el de siempre.
   */
  textoAConfirmar?: string
  /** Rótulo del campo: «Para confirmar, escribe el código del registro». Solo se usa con `textoAConfirmar`. */
  etiquetaDelTexto?: string
}

const DESCRIPCION_POR_DEFECTO = 'Se borrará de forma definitiva. Esta acción no se puede deshacer.'

export function ConfirmarEliminarDialog({
  titulo,
  descripcion = DESCRIPCION_POR_DEFECTO,
  etiquetasDeUso,
  eliminar,
  textoExito,
  alCerrar,
  devolverFoco,
  textoAConfirmar,
  etiquetaDelTexto,
}: ConfirmarEliminarDialogProps) {
  return (
    <ConfirmarAccionDialog
      titulo={titulo}
      descripcion={descripcion}
      textoConfirmar="Eliminar"
      textoEnCurso="Eliminando…"
      destructiva
      ejecutar={eliminar}
      textoExito={textoExito}
      alCerrar={alCerrar}
      devolverFoco={devolverFoco}
      textoAConfirmar={textoAConfirmar}
      etiquetaDelTexto={etiquetaDelTexto}
      explicarError={(error) => {
        const uso = usoDeError(error)
        if (uso === null) return textoDeError(error)
        return (
          <>
            <p>{mensajeDeError(error)}</p>
            <p className="mt-2 font-medium">Lo están usando:</p>
            <ul className="list-disc pl-5">
              {describirUso(uso, etiquetasDeUso).map((frase) => (
                <li key={frase}>{frase}</li>
              ))}
            </ul>
          </>
        )
      }}
    />
  )
}
