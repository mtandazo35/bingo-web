/** Auditoría general: quién cambió qué, cuándo y desde dónde. El detalle de cada cambio se abre en un modal. */
import { useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { formatearFecha } from '@/lib/formato'
import type { Cambio } from './api'
import { PantallaDeRegistros } from './PantallaDeRegistros'
import { ACCIONES, lineasDeDetalle, OBJETOS } from './textos'

const accionDe = (c: Cambio) => ACCIONES[c.accion] ?? c.accion
const autorDe = (c: Cambio) => c.actor_nombre || (c.actor_id === null ? 'Sistema' : `Cuenta eliminada n.º ${c.actor_id}`)
const objetoDe = (c: Cambio) => OBJETOS.find((o) => o.tipo === c.objetivo_tipo)
const nombreDeObjeto = (c: Cambio) => c.objetivo_nombre || (c.objetivo_id === null ? '—' : `${objetoDe(c)?.nombre ?? c.objetivo_tipo} n.º ${c.objetivo_id}`)

function Objeto({ cambio: c }: { cambio: Cambio }) {
  const tipo = objetoDe(c)
  const nombre = nombreDeObjeto(c)
  if (tipo === undefined || !c.objetivo_existe) return <span title={nombre}>{nombre}</span>
  return <Link to={`${tipo.ruta}/${c.objetivo_id}`} title={nombre} className="text-primary underline-offset-4 hover:underline">{nombre}</Link>
}

function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{etiqueta}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  )
}

function Detalle({ cambio: c, alCerrar }: { cambio: Cambio; alCerrar: () => void }) {
  const lineas = lineasDeDetalle(c.detalle)
  return (
    <Dialog open onOpenChange={(abierto) => { if (!abierto) alCerrar() }}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="pr-8">{accionDe(c)}</DialogTitle>
          <DialogDescription>{formatearFecha(c.creado_en)} (hora de Ecuador)</DialogDescription>
        </DialogHeader>
        <dl className="grid gap-3 sm:grid-cols-2">
          <Dato etiqueta="Quién">{autorDe(c)}</Dato>
          <Dato etiqueta="Desde (IP)">{c.ip || '—'}</Dato>
          <Dato etiqueta={objetoDe(c)?.nombre ?? 'Objeto'}><Objeto cambio={c} />{!c.objetivo_existe && c.objetivo_id !== null && c.objetivo_tipo !== 'actualizacion' && ' (eliminado)'}</Dato>
        </dl>
        {lineas.length > 0 && (
          <ul className="divide-y rounded-lg border">
            {lineas.map((l) => (
              <li key={l.campo} className="px-3 py-2 break-words">
                <span className="block text-xs text-muted-foreground">{l.campo}</span>
                {l.antes !== undefined && <><span className="text-muted-foreground">{l.antes}</span> → </>}
                <span className="font-medium">{l.despues}</span>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  )
}

export function AuditoriaPage() {
  const [url] = useSearchParams()
  const [abierto, setAbierto] = useState<Cambio | null>(null)
  const tipo = OBJETOS.find((o) => o.tipo === url.get('tipo'))
  const acciones = Object.entries(ACCIONES).filter(([a]) => tipo === undefined || tipo.es(a))
  const boton = (c: Cambio) => (
    <button
      type="button"
      title={accionDe(c)}
      onClick={() => setAbierto(c)}
      className="max-w-full truncate rounded-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 pointer-coarse:min-h-11"
    >
      {accionDe(c)}
    </button>
  )
  return (
    <>
      <PantallaDeRegistros<Cambio>
        recurso="auditoria"
        titulo="Auditoría"
        descripcion="Quién cambió qué y cuándo. No se puede editar ni borrar."
        pista="Buscar persona, bingo o rol"
        sustantivo={{ singular: 'cambio', plural: 'cambios' }}
        filtros={[
          { clave: 'tipo', etiqueta: 'Objeto', todos: 'Todos', opciones: OBJETOS.map((o) => ({ valor: o.tipo, texto: o.plural })), limpia: 'accion' },
          { clave: 'accion', etiqueta: 'Acción', todos: 'Todas', opciones: acciones.map(([valor, texto]) => ({ valor, texto })) },
        ]}
        columnas={[
          { id: 'fecha', titulo: 'Fecha', celda: (c) => formatearFecha(c.creado_en) },
          { id: 'quien', titulo: 'Quién', celda: autorDe, completo: autorDe },
          { id: 'accion', titulo: 'Acción', celda: boton },
          { id: 'objeto', titulo: 'Objeto', celda: (c) => <Objeto cambio={c} /> },
          { id: 'ip', titulo: 'IP', celda: (c) => c.ip || '—' },
        ]}
        tarjeta={(c) => (
          <>
            <div className="flex min-w-0">{boton(c)}</div>
            <p className="truncate"><Objeto cambio={c} /></p>
            <p className="text-xs text-muted-foreground">{autorDe(c)} · {formatearFecha(c.creado_en)}</p>
          </>
        )}
      />
      {abierto !== null && <Detalle cambio={abierto} alCerrar={() => setAbierto(null)} />}
    </>
  )
}
