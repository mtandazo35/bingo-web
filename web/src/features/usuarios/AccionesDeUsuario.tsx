/**
 * Acciones sobre un usuario, iguales en la lista (iconos) y en la ficha (con texto). En la cuenta propia solo se ofrece
 * editar: nadie se desactiva a sí mismo y la contraseña propia se cambia en «Mi perfil», que pide la actual.
 */
import { useState } from 'react'
import { KeyRound, Pencil, UserCheck, UserX } from 'lucide-react'
import { Link } from 'react-router'
import { ConfirmarAccionDialog } from '@/components/ConfirmarAccionDialog'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/contract'
import { activarUsuario } from './api'
import { FijarClaveDialog } from './FijarClaveDialog'
import { useRefrescarUsuarios } from './hooks'
import type { Usuario } from './tipos'

export function AccionesDeUsuario({ usuario, compactas = false }: { usuario: Usuario; compactas?: boolean }) {
  const { usuario: yo } = useAuth()
  const refrescar = useRefrescarUsuarios()
  const [abierto, setAbierto] = useState<'clave' | 'estado' | null>(null)
  const nombre = `${usuario.nombre} ${usuario.apellido}`
  const cambioDeEstado = usuario.activo ? 'Desactivar' : 'Restaurar'
  const IconoDeEstado = usuario.activo ? UserX : UserCheck
  const cerrar = () => setAbierto(null)
  const boton = (texto: string) =>
    compactas
      ? ({ variant: 'ghost', size: 'icon-sm', title: texto, 'aria-label': `${texto}: ${nombre}`, className: 'pointer-coarse:size-11' } as const)
      : ({ variant: 'outline' } as const)

  return (
    <>
      <Button asChild {...boton('Editar')}>
        <Link to={`/usuarios/${usuario.id}/editar`}><Pencil aria-hidden="true" />{!compactas && 'Editar'}</Link>
      </Button>
      {usuario.id !== yo?.id && (
        <>
          <Button type="button" {...boton('Cambiar contraseña')} onClick={() => setAbierto('clave')}>
            <KeyRound aria-hidden="true" />{!compactas && 'Cambiar contraseña'}
          </Button>
          <Button type="button" {...boton(cambioDeEstado)} onClick={() => setAbierto('estado')}>
            <IconoDeEstado aria-hidden="true" />{!compactas && cambioDeEstado}
          </Button>
        </>
      )}
      {abierto === 'clave' && <FijarClaveDialog usuario={usuario} alCerrar={cerrar} />}
      {abierto === 'estado' && (
        <ConfirmarAccionDialog
          titulo={`¿${cambioDeEstado} a ${nombre}?`}
          descripcion={usuario.activo ? 'Se cerrarán sus sesiones y no podrá entrar hasta que se restaure su cuenta.' : 'Podrá volver a entrar con su contraseña.'}
          textoConfirmar={cambioDeEstado}
          textoEnCurso={usuario.activo ? 'Desactivando…' : 'Restaurando…'}
          destructiva={usuario.activo}
          ejecutar={async () => {
            await activarUsuario(usuario.id, !usuario.activo)
            void refrescar()
          }}
          textoExito={`Usuario ${usuario.activo ? 'desactivado' : 'restaurado'}: ${nombre}.`}
          alCerrar={cerrar}
        />
      )}
    </>
  )
}
