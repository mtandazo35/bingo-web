/**
 * La persona de la barra superior: círculo con iniciales, nombre y rol, que abre un menú con sus datos, «Mi perfil» y
 * «Cerrar sesión». Cerrar la sesión llama a `logout` del proveedor; al quedar la sesión en `anonimo`,
 * `RequireAuth` lleva a `/login` (sin guardar la ruta de origen: el cierre es voluntario).
 *
 * En pantallas pequeñas (menos de 640 px) el nombre y el rol se quedan solo para lectores de pantalla: no hay
 * sitio en la barra, y el menú los repite con el correo. El botón mide 44 px.
 */
import { useRef } from 'react'
import { ChevronDown, LogOut, UserRound } from 'lucide-react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useAuth, type Me } from '@/features/auth/contract'
import { cn } from '@/lib/utils'

/** Las iniciales del círculo de la persona: la primera letra del nombre y la del apellido. */
function iniciales(usuario: Me): string {
  const a = usuario.nombre.trim().charAt(0)
  const b = usuario.apellido.trim().charAt(0)
  return `${a}${b}`.toUpperCase()
}

export function MenuDePersona({ usuario }: { usuario: Me }) {
  const { logout } = useAuth()
  // Segunda barrera contra un doble «Cerrar sesión» mientras la petición sigue en curso.
  const cerrando = useRef(false)
  const nombreCompleto = `${usuario.nombre} ${usuario.apellido}`

  async function cerrarSesion() {
    if (cerrando.current) return
    cerrando.current = true
    try {
      await logout()
    } finally {
      cerrando.current = false
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          className="h-11 min-w-11 shrink-0 gap-2 px-1 sm:px-2"
          aria-label={`Cuenta de ${nombreCompleto}`}
        >
          <span
            aria-hidden="true"
            className={cn(
              'flex size-9 shrink-0 items-center justify-center rounded-full',
              'bg-accent text-sm font-semibold text-accent-foreground',
            )}
          >
            {iniciales(usuario)}
          </span>
          <span className="min-w-0 max-w-40 text-left max-sm:sr-only">
            <span className="block truncate text-sm font-medium" title={nombreCompleto}>
              {nombreCompleto}
            </span>
            <span className="block truncate text-xs font-normal text-muted-foreground" title={usuario.rol_nombre}>
              {usuario.rol_nombre}
            </span>
          </span>
          <ChevronDown aria-hidden="true" className="size-4 text-muted-foreground max-sm:hidden" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64 max-w-[calc(100vw-1rem)]">
        <DropdownMenuLabel className="space-y-0.5 px-2 py-2 font-normal">
          <span className="block truncate text-sm font-medium text-foreground" title={nombreCompleto}>
            {nombreCompleto}
          </span>
          <span className="block truncate text-xs" title={usuario.correo}>
            {usuario.correo}
          </span>
          <span className="block truncate text-xs" title={usuario.rol_nombre}>
            {usuario.rol_nombre}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild className="min-h-11 px-2">
          <Link to="/perfil"><UserRound aria-hidden="true" />Mi perfil</Link>
        </DropdownMenuItem>
        <DropdownMenuItem className="min-h-11 px-2" onSelect={() => void cerrarSesion()}>
          <LogOut aria-hidden="true" />
          Cerrar sesión
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
