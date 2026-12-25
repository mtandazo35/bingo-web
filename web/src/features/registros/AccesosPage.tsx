/** Accesos: quién entró, quién lo intentó y cómo terminó cada sesión. */
import { Badge } from '@/components/ui/badge'
import { formatearFecha } from '@/lib/formato'
import type { Acceso } from './api'
import { PantallaDeRegistros } from './PantallaDeRegistros'
import { equipo, MOTIVOS, RESULTADOS } from './textos'

function Resultado({ acceso: a }: { acceso: Acceso }) {
  const r = RESULTADOS[a.resultado]
  return <Badge variant={r?.tono ?? 'neutro'}>{r?.texto ?? a.resultado}</Badge>
}
const motivoDe = (a: Acceso) => MOTIVOS[a.motivo] ?? a.motivo

export function AccesosPage() {
  return (
    <PantallaDeRegistros<Acceso>
      recurso="accesos"
      titulo="Accesos"
      descripcion="Entradas, intentos fallidos y cierres de sesión de los últimos 90 días."
      pista="Buscar por correo, nombre o IP"
      sustantivo={{ singular: 'registro', plural: 'registros' }}
      filtros={[{
        clave: 'resultado', etiqueta: 'Resultado', todos: 'Todos', opciones: [
          { valor: 'ok', texto: 'Entradas' },
          { valor: 'fallidos', texto: 'Intentos fallidos' },
          { valor: 'salida', texto: 'Cierres de sesión' },
          { valor: 'sesion_revocada', texto: 'Cerradas por el sistema' },
        ],
      }]}
      columnas={['Fecha', 'Correo', 'Nombre', 'Resultado', 'Motivo', 'IP', 'Equipo']}
      celdas={(a) => [
        formatearFecha(a.creado_en),
        <span key="correo" title={a.correo}>{a.correo || '—'}</span>,
        a.nombre || '—',
        <Resultado key="resultado" acceso={a} />,
        <span key="motivo" title={motivoDe(a)}>{motivoDe(a) || '—'}</span>,
        a.ip || '—',
        <span key="equipo" title={a.user_agent}>{equipo(a.user_agent)}</span>,
      ]}
      tarjeta={(a) => (
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-3">
            <span className="min-w-0 truncate font-medium" title={a.correo}>{a.correo || '—'}</span>
            <Resultado acceso={a} />
          </div>
          {a.motivo !== '' && <p>{motivoDe(a)}</p>}
          <p className="text-xs text-muted-foreground">{formatearFecha(a.creado_en)} · {a.ip || 'sin IP'} · {equipo(a.user_agent)}</p>
        </div>
      )}
    />
  )
}
