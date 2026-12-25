/** Pantalla de inicio (`/`): accesos según los permisos de la persona y los bingos más recientes. */
import type { ReactNode } from 'react'
import { ArrowRight, CalendarDays, Dices, Grid3x3, Play, Plus, ScrollText, Users, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { tienePermiso, useAuth } from '@/features/auth/contract'
import { fechaLarga } from '@/features/eventos/papel'
import { useEventos } from '@/features/eventos/hooks'
import type { Evento } from '@/features/eventos/tipos'
import { useTituloDeDocumento } from '@/lib/useTituloDeDocumento'
import { cn } from '@/lib/utils'

const BOLAS = [
  { letra: 'B', numero: 7, fondo: 'bg-[#2f5d9a]' },
  { letra: 'I', numero: 22, fondo: 'bg-[#b91c1c]' },
  { letra: 'N', numero: 38, fondo: 'bg-[#475569]' },
  { letra: 'G', numero: 54, fondo: 'bg-[#0b6b5d]' },
  { letra: 'O', numero: 71, fondo: 'bg-[#92400e]' },
]

/** Adorno: las cinco bolas de la palabra BINGO. */
function Bolas() {
  return (
    <div aria-hidden="true" className="flex justify-center gap-2 sm:gap-3">
      {BOLAS.map(({ letra, numero, fondo }, i) => (
        <span
          key={letra}
          className={cn('flex size-14 items-center justify-center rounded-full shadow-lg ring-1 ring-black/20 sm:size-20', fondo, i % 2 === 1 && 'translate-y-3')}
          style={{ backgroundImage: 'radial-gradient(circle at 32% 26%, rgb(255 255 255 / 0.55), transparent 45%)' }}
        >
          <span className="flex size-9 flex-col items-center justify-center rounded-full bg-white leading-none font-black text-slate-900 sm:size-12">
            <span className="text-[0.6rem] sm:text-xs">{letra}</span>
            <span className="text-sm tabular-nums sm:text-lg">{numero}</span>
          </span>
        </span>
      ))}
    </div>
  )
}

function Acceso({ a, icono: Icono, titulo, children }: { a: string; icono: LucideIcon; titulo: string; children: ReactNode }) {
  return (
    <Link to={a} className="group flex items-center gap-4 rounded-xl border bg-card p-4 outline-none transition-shadow hover:border-primary/40 hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-oro-suave text-oro-suave-foreground"><Icono aria-hidden="true" className="size-5" /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{titulo}</span>
        <span className="block text-sm text-muted-foreground">{children}</span>
      </span>
      <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1" />
    </Link>
  )
}

function Bingo({ evento: e }: { evento: Evento }) {
  return (
    <li className="flex flex-col overflow-hidden rounded-xl border bg-card">
      <span aria-hidden="true" className="h-2" style={{ background: e.color }} />
      <div className="flex flex-1 flex-col gap-3 p-4">
        <Link to={`/eventos/${e.id}`} className="line-clamp-2 font-semibold underline-offset-4 hover:underline">{e.titulo}</Link>
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <CalendarDays aria-hidden="true" className="size-4 shrink-0" />{fechaLarga(e.fecha) || 'Sin fecha'}{e.fecha && e.hora && `, ${e.hora}`}
        </p>
        <div className="mt-auto flex items-center justify-between gap-2">
          <Badge variant="secondary">{e.hojas.toLocaleString('es')} {e.hojas === 1 ? 'hoja' : 'hojas'}</Badge>
          {e.hojas > 0
            ? <Button asChild size="sm"><Link to={`/eventos/${e.id}/juego`} aria-label={`Jugar ${e.titulo}`}><Play aria-hidden="true" />Jugar</Link></Button>
            : <Button asChild size="sm" variant="outline"><Link to={`/eventos/${e.id}`} aria-label={`Preparar ${e.titulo}`}>Preparar</Link></Button>}
        </div>
      </div>
    </li>
  )
}

function Recientes() {
  const { data } = useEventos({ q: '', archivados: false, pagina: 1, tamano: 3 })
  // Sin datos no se enseña nada: el Inicio sirve igual y la lista completa ya explica sus errores.
  if (data === undefined || data.items.length === 0) return null
  return (
    <section className="space-y-3" aria-labelledby="recientes">
      <h2 id="recientes" className="font-semibold">Bingos recientes</h2>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{data.items.map((e) => <Bingo key={e.id} evento={e} />)}</ul>
    </section>
  )
}

export function InicioPage() {
  useTituloDeDocumento('Inicio')
  const { usuario } = useAuth()
  const puede = (p: Parameters<typeof tienePermiso>[1]) => tienePermiso(usuario, p)
  return (
    <div className="space-y-6">
      <section className="menu-lateral grid items-center gap-8 overflow-hidden rounded-2xl bg-sidebar px-5 py-8 text-sidebar-foreground sm:px-8 lg:grid-cols-[minmax(0,1fr)_auto]">
        <div className="space-y-3">
          <h1 className="text-sm font-semibold tracking-widest text-sidebar-ring uppercase">Inicio</h1>
          <p className="text-3xl leading-tight font-bold text-balance text-white sm:text-4xl">Hola, {usuario?.nombre ?? ''}</p>
          <p className="max-w-prose">Diseña la hoja, genera las tablas sin repetir ninguna y canta los números el día del bingo.</p>
          {puede('eventos:gestionar') && (
            <Button asChild size="lg" className="bg-oro text-oro-foreground hover:bg-oro/85">
              <Link to="/eventos/nuevo"><Plus aria-hidden="true" />Crear un bingo</Link>
            </Button>
          )}
        </div>
        <Bolas />
      </section>
      <nav aria-label="Accesos" className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
        {puede('eventos:ver') && <Acceso a="/eventos" icono={Grid3x3} titulo="Generador de bingos">Diseño, hojas e impresión</Acceso>}
        {puede('eventos:gestionar') && <Acceso a="/jugar" icono={Dices} titulo="Iniciar jugada">Elige el bingo y las tablas</Acceso>}
        {puede('usuarios:gestionar') && <Acceso a="/usuarios" icono={Users} titulo="Usuarios">Cuentas y roles</Acceso>}
        {puede('auditoria:ver') && <Acceso a="/auditoria" icono={ScrollText} titulo="Auditoría">Quién hizo cada cambio</Acceso>}
      </nav>
      {puede('eventos:ver') && <Recientes />}
    </div>
  )
}
