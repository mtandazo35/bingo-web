/** «Mi perfil»: cada persona edita sus datos y cambia su propia contraseña. El correo y el rol los lleva un administrador. */
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { ErrorDeCarga } from '@/components/ErrorDeCarga'
import { CargandoLista } from '@/components/ListaEstados'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Form } from '@/components/ui/form'
import { useAuth } from '@/features/auth/contract'
import { aplicarErrorDeServidor } from '@/lib/errores'
import { useTituloDeDocumento } from '@/lib/useTituloDeDocumento'
import { cambiarClave, editarPerfil } from './api'
import { CampoClaveNueva } from './CampoClaveNueva'
import { CamposPersonales } from './CamposPersonales'
import { usePerfil, useRefrescarUsuarios } from './hooks'
import type { DatosPersonales, Usuario } from './tipos'

const PANEL = 'space-y-4 rounded-xl border bg-card p-4 sm:p-5'

function Aviso({ texto }: { texto: string | null }) {
  return texto === null ? null : (
    <Alert variant="destructive">
      <AlertDescription>{texto}</AlertDescription>
    </Alert>
  )
}

function FormularioDatos({ perfil }: { perfil: Usuario }) {
  const { refrescar } = useAuth()
  const refrescarUsuarios = useRefrescarUsuarios()
  const [aviso, setAviso] = useState<string | null>(null)
  const formulario = useForm<DatosPersonales>({
    defaultValues: { nombre: perfil.nombre, apellido: perfil.apellido, telefono: perfil.telefono, direccion: perfil.direccion },
  })
  const { isDirty, isSubmitting } = formulario.formState

  async function guardar(datos: DatosPersonales) {
    setAviso(null)
    try {
      const { nombre, apellido, telefono, direccion } = await editarPerfil(datos)
      formulario.reset({ nombre, apellido, telefono, direccion })
      toast.success('Perfil actualizado.')
      void refrescarUsuarios()
      await refrescar()
    } catch (error) {
      setAviso(aplicarErrorDeServidor(error, formulario, { campos: ['nombre', 'apellido', 'telefono', 'direccion'] }))
    }
  }

  return (
    <Form {...formulario}>
      <form noValidate aria-label="Mis datos" onSubmit={(e) => void formulario.handleSubmit(guardar)(e)} className={PANEL}>
        <h2 className="font-semibold">Mis datos</h2>
        <p className="text-sm break-words text-muted-foreground">{perfil.correo} · {perfil.rol_nombre}</p>
        <div className="grid items-start gap-4 sm:grid-cols-2"><CamposPersonales control={formulario.control} propios /></div>
        <Aviso texto={aviso} />
        <div className="flex justify-end">
          <Button type="submit" disabled={!isDirty || isSubmitting}>{isSubmitting ? 'Guardando…' : 'Guardar cambios'}</Button>
        </div>
      </form>
    </Form>
  )
}

const SIN_CLAVES = { clave_actual: '', clave_nueva: '', repetida: '' }

function FormularioClave({ correo }: { correo: string }) {
  const refrescarUsuarios = useRefrescarUsuarios()
  const [aviso, setAviso] = useState<string | null>(null)
  const formulario = useForm({ defaultValues: SIN_CLAVES })
  const { control, formState: { isSubmitting } } = formulario

  async function guardar({ clave_actual, clave_nueva, repetida }: typeof SIN_CLAVES) {
    setAviso(null)
    if (clave_nueva !== repetida) {
      formulario.setError('repetida', { message: 'Las contraseñas no coinciden.' }, { shouldFocus: true })
      return
    }
    try {
      await cambiarClave(clave_actual, clave_nueva)
      formulario.reset(SIN_CLAVES)
      toast.success('Contraseña cambiada. Se cerraron tus otras sesiones.')
      void refrescarUsuarios()
    } catch (error) {
      setAviso(aplicarErrorDeServidor(error, formulario, { campos: ['clave_actual', 'clave_nueva'] }))
    }
  }

  return (
    <Form {...formulario}>
      <form noValidate aria-label="Cambiar contraseña" onSubmit={(e) => void formulario.handleSubmit(guardar)(e)} className={PANEL}>
        <h2 className="font-semibold">Cambiar contraseña</h2>
        {/* Oculto: le dice al gestor de contraseñas del navegador de qué cuenta es la clave. */}
        <input type="text" name="username" autoComplete="username" value={correo} readOnly hidden />
        <CampoClaveNueva control={control} nombre="clave_actual" etiqueta="Contraseña actual" autoComplete="current-password" />
        <CampoClaveNueva control={control} nombre="clave_nueva" etiqueta="Contraseña nueva" descripcion="Mínimo 10 caracteres." />
        <CampoClaveNueva control={control} nombre="repetida" etiqueta="Repite la contraseña nueva" />
        <Aviso texto={aviso} />
        <div className="flex justify-end">
          <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Cambiando…' : 'Cambiar contraseña'}</Button>
        </div>
      </form>
    </Form>
  )
}

export function PerfilPage() {
  useTituloDeDocumento('Mi perfil')
  const consulta = usePerfil()
  return (
    <section className="max-w-3xl space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Mi perfil</h1>
      {consulta.isError ? (
        <ErrorDeCarga titulo="No se pudo cargar tu perfil" error={consulta.error} alReintentar={() => void consulta.refetch()} />
      ) : consulta.data === undefined ? (
        <CargandoLista texto="Cargando perfil…" />
      ) : (
        <>
          <FormularioDatos perfil={consulta.data} />
          <FormularioClave correo={consulta.data.correo} />
        </>
      )}
    </section>
  )
}
