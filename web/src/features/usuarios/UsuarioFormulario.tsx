/** Modal de alta y edición de un usuario. El servidor valida; aquí se enseña cada error en su campo. */
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { CampoSelect, CampoTexto } from '@/components/CamposFormulario'
import { ModalDeAlta } from '@/components/ModalDeAlta'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Form } from '@/components/ui/form'
import { useAuth } from '@/features/auth/contract'
import { aplicarErrorDeServidor } from '@/lib/errores'
import { crearUsuario, editarUsuario } from './api'
import { CampoClaveNueva } from './CampoClaveNueva'
import { CamposPersonales } from './CamposPersonales'
import { useRefrescarUsuarios, useRoles } from './hooks'
import type { DatosPersonales, Usuario } from './tipos'

interface Valores extends DatosPersonales {
  correo: string
  rol: string
  clave: string
}

const CAMPOS = ['nombre', 'apellido', 'telefono', 'direccion', 'correo', 'rol', 'clave'] as const

export function UsuarioFormulario({ usuario }: { usuario: Usuario | null }) {
  const navigate = useNavigate()
  const { usuario: yo, refrescar } = useAuth()
  const roles = useRoles()
  const refrescarUsuarios = useRefrescarUsuarios()
  const [aviso, setAviso] = useState<string | null>(null)
  const formulario = useForm<Valores>({
    defaultValues: {
      nombre: usuario?.nombre ?? '', apellido: usuario?.apellido ?? '', telefono: usuario?.telefono ?? '',
      direccion: usuario?.direccion ?? '', correo: usuario?.correo ?? '', rol: usuario ? String(usuario.rol) : '', clave: '',
    },
  })
  const { control, formState, handleSubmit } = formulario

  async function guardar({ clave, rol, ...resto }: Valores) {
    setAviso(null)
    const datos = { ...resto, rol: Number(rol) }
    try {
      const guardado = usuario === null ? await crearUsuario({ ...datos, clave }) : await editarUsuario(usuario.id, datos)
      toast.success(usuario === null ? 'Usuario creado.' : 'Cambios guardados.')
      // Editarse a uno mismo cambia el nombre de la barra y quizá los permisos.
      if (guardado.id === yo?.id) await refrescar()
      void refrescarUsuarios()
      void navigate(`/usuarios/${guardado.id}`)
    } catch (error) {
      setAviso(aplicarErrorDeServidor(error, formulario, { campos: CAMPOS, porCodigo: { correo_duplicado: 'correo' } }))
    }
  }

  return (
    <ModalDeAlta
      titulo={usuario === null ? 'Nuevo usuario' : 'Editar usuario'}
      volverA={usuario === null ? '/usuarios' : `/usuarios/${usuario.id}`}
      sucio={formState.isDirty && !formState.isSubmitSuccessful}
    >
      <Form {...formulario}>
        <form noValidate onSubmit={(e) => void handleSubmit(guardar)(e)} className="space-y-5">
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <CamposPersonales control={control} />
            <CampoTexto control={control} nombre="correo" etiqueta="Correo" type="email" autoComplete="off" />
            <CampoSelect
              control={control}
              nombre="rol"
              etiqueta="Rol"
              placeholder="Elige un rol"
              opciones={(roles.data?.items ?? []).map((r) => ({ valor: String(r.id), etiqueta: r.nombre }))}
              carga={{ cargando: roles.isPending, fallo: roles.isError, reintentar: () => void roles.refetch() }}
              catalogo="los roles"
            />
            {usuario === null && (
              <div className="sm:col-span-2">
                <CampoClaveNueva control={control} nombre="clave" etiqueta="Contraseña inicial" descripcion="Mínimo 10 caracteres. Entrégasela a la persona: podrá cambiarla en «Mi perfil»." />
              </div>
            )}
          </div>
          {aviso !== null && (
            <Alert variant="destructive">
              <AlertDescription>{aviso}</AlertDescription>
            </Alert>
          )}
          <div className="flex justify-end">
            <Button type="submit" disabled={formState.isSubmitting} className="max-sm:w-full">
              {formState.isSubmitting ? 'Guardando…' : usuario === null ? 'Crear usuario' : 'Guardar cambios'}
            </Button>
          </div>
        </form>
      </Form>
    </ModalDeAlta>
  )
}
