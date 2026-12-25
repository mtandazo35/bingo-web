/** Modal de alta y edición de un rol: su nombre y lo que permite. */
import { useState } from 'react'
import { useController, useForm } from 'react-hook-form'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { CampoTexto } from '@/components/CamposFormulario'
import { ModalDeAlta } from '@/components/ModalDeAlta'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Form } from '@/components/ui/form'
import { GRUPOS_DE_PERMISOS } from '@/features/auth/permisos'
import { aplicarErrorDeServidor } from '@/lib/errores'
import { guardarRol } from './api'
import { useRefrescarRoles } from './hooks'
import type { Rol } from './tipos'

export function RolFormulario({ rol }: { rol: Rol | null }) {
  const navigate = useNavigate()
  const refrescar = useRefrescarRoles()
  const [aviso, setAviso] = useState<string | null>(null)
  const formulario = useForm<{ nombre: string; permisos: string[] }>({
    defaultValues: { nombre: rol?.nombre ?? '', permisos: rol?.permisos ?? [] },
  })
  const { control, formState, handleSubmit } = formulario
  const { field, fieldState } = useController({ control, name: 'permisos' })
  const elegidos = field.value

  function marcar(permiso: string, base: string, si: boolean) {
    // Hacer algo con los bingos exige verlos.
    field.onChange(si ? [...new Set([...elegidos, base, permiso])].sort() : elegidos.filter((p) => p !== permiso))
  }

  async function guardar(datos: { nombre: string; permisos: string[] }) {
    setAviso(null)
    try {
      await guardarRol(rol?.id ?? null, datos)
      toast.success(rol === null ? 'Rol creado.' : 'Cambios guardados.')
      void refrescar()
      void navigate('/usuarios/roles')
    } catch (error) {
      setAviso(aplicarErrorDeServidor(error, formulario, { campos: ['nombre', 'permisos'], porCodigo: { rol_duplicado: 'nombre' } }))
    }
  }

  return (
    <ModalDeAlta
      titulo={rol === null ? 'Nuevo rol' : 'Editar rol'}
      volverA="/usuarios/roles"
      sucio={formState.isDirty && !formState.isSubmitSuccessful}
    >
      <Form {...formulario}>
        <form noValidate onSubmit={(e) => void handleSubmit(guardar)(e)} className="space-y-5">
          <CampoTexto control={control} nombre="nombre" etiqueta="Nombre del rol" autoComplete="off" />
          {GRUPOS_DE_PERMISOS.map((g) => (
            <fieldset key={g.grupo} className="space-y-1">
              <legend className="mb-1 text-sm font-semibold">{g.grupo}</legend>
              {g.permisos.map(({ permiso, texto }) => {
                const incluido = permiso === g.base && g.permisos.some((p) => p.permiso !== g.base && elegidos.includes(p.permiso))
                return (
                  <label key={permiso} className="flex min-h-9 items-center gap-2.5 text-sm pointer-coarse:min-h-11">
                    <Checkbox checked={elegidos.includes(permiso)} disabled={incluido} onCheckedChange={(v) => marcar(permiso, g.base, v === true)} />
                    {texto}
                  </label>
                )
              })}
            </fieldset>
          ))}
          {fieldState.error?.message !== undefined && <p role="alert" className="text-sm text-destructive">{fieldState.error.message}</p>}
          <p className="text-sm text-muted-foreground">
            Administrar usuarios y roles es solo del Administrador.{rol !== null && ' Los cambios valen enseguida para quienes tienen este rol.'}
          </p>
          {aviso !== null && (
            <Alert variant="destructive">
              <AlertDescription>{aviso}</AlertDescription>
            </Alert>
          )}
          <div className="flex justify-end">
            <Button type="submit" disabled={formState.isSubmitting} className="max-sm:w-full">
              {formState.isSubmitting ? 'Guardando…' : rol === null ? 'Crear rol' : 'Guardar cambios'}
            </Button>
          </div>
        </form>
      </Form>
    </ModalDeAlta>
  )
}
