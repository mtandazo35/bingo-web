/** El administrador pone una contraseña nueva a otra persona. No se cierra hasta que el servidor acepta. */
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Form } from '@/components/ui/form'
import { aplicarErrorDeServidor } from '@/lib/errores'
import { fijarClave } from './api'
import { CampoClaveNueva } from './CampoClaveNueva'
import { useRefrescarUsuarios } from './hooks'
import type { Usuario } from './tipos'

export function FijarClaveDialog({ usuario, alCerrar }: { usuario: Usuario; alCerrar: () => void }) {
  const formulario = useForm({ defaultValues: { clave: '' } })
  const { isSubmitting } = formulario.formState
  const refrescar = useRefrescarUsuarios()
  const [aviso, setAviso] = useState<string | null>(null)
  const nombre = `${usuario.nombre} ${usuario.apellido}`

  async function guardar({ clave }: { clave: string }) {
    setAviso(null)
    try {
      await fijarClave(usuario.id, clave)
      toast.success(`Contraseña cambiada: ${nombre}.`)
      void refrescar()
      alCerrar()
    } catch (error) {
      setAviso(aplicarErrorDeServidor(error, formulario, { campos: ['clave'] }))
    }
  }

  return (
    <Dialog open onOpenChange={(abierto) => { if (!abierto && !isSubmitting) alCerrar() }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Cambiar contraseña</DialogTitle>
          <DialogDescription>{nombre} tendrá que volver a entrar con la contraseña nueva en todos sus equipos.</DialogDescription>
        </DialogHeader>
        <Form {...formulario}>
          <form noValidate onSubmit={(e) => void formulario.handleSubmit(guardar)(e)} className="space-y-4">
            <CampoClaveNueva control={formulario.control} nombre="clave" etiqueta="Contraseña nueva" descripcion="Mínimo 10 caracteres." />
            {aviso !== null && (
              <Alert variant="destructive">
                <AlertDescription>{aviso}</AlertDescription>
              </Alert>
            )}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button type="button" variant="outline" disabled={isSubmitting} onClick={alCerrar}>Cancelar</Button>
              <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Cambiando…' : 'Cambiar contraseña'}</Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
