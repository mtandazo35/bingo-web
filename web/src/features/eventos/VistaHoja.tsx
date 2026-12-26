/**
 * Vista de una hoja en pantalla, con la misma distribución que el PDF (`api/internal/hojapdf`). Todo se mide en `cqw`
 * (ancho del papel), así se ve igual a cualquier tamaño. El papel es blanco también con el tema oscuro.
 */
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { QrCode } from 'lucide-react'
import { cn } from '@/lib/utils'
import { urlDeImagen } from './api'
import { cartonDeEjemplo, CENTRO } from './figuras'
import { ALTO_COMPLETO, ALTO_LADO, ALTO_TABLA, colorDeTexto, colorSobreBlanco, ESCALA_TEXTO, fechaLarga, pt, tamanoDelCentro } from './papel'
import type { DatosEvento, Hoja, ImagenDeHoja } from './tipos'

interface FotosProps {
  fotos: ImagenDeHoja[]
  eventoId: number | undefined
}

/** Una línea que, como en el PDF, reduce la letra hasta que cabe en su sitio en vez de cortarse. */
function Linea({ tam, avance, color, negrita, children }: { tam: number; avance: number; color: string; negrita: boolean; children: string }) {
  const ref = useRef<HTMLParagraphElement>(null)
  // Sin dependencias: el hueco también cambia con las imágenes y con los demás textos.
  useLayoutEffect(() => {
    const p = ref.current
    if (p === null) return
    p.style.fontSize = pt(tam)
    if (p.scrollWidth > p.clientWidth && p.scrollWidth > 0) p.style.fontSize = pt(Math.max(6, (tam * p.clientWidth) / p.scrollWidth - 0.05))
  })
  return <p ref={ref} className={cn('-mb-[0.25em] truncate pb-[0.25em]', negrita && 'font-bold')} style={{ color, fontSize: pt(tam), lineHeight: pt(avance) }}>{children}</p>
}

function Lado({ fotos, eventoId, lado, alCargar }: FotosProps & { lado: 'izquierda' | 'centro' | 'derecha'; alCargar: () => void }) {
  if (fotos.length === 0) return null
  return (
    <div className="flex min-w-0 items-start" style={{ gap: pt(6) }}>
      {fotos.map((x, i) => (
        <img
          key={i} src={urlDeImagen(eventoId, x)} alt="" onLoad={alCargar} className="min-w-0 object-contain"
          style={{ height: pt(ALTO_LADO[x.tamano]), maxWidth: pt(ALTO_LADO[x.tamano] * (lado === 'centro' ? 4 : 1.45)) }}
        />
      ))}
    </div>
  )
}

function Cabecera({ datos, eventoId }: { datos: DatosEvento; eventoId: number | undefined }) {
  const [, setCargadas] = useState(0)
  const alCargar = () => setCargadas((n) => n + 1)
  const { encabezado: e, imagenes } = datos
  const en = (lugar: ImagenDeHoja['lugar']) => imagenes.filter((x) => x.lugar === lugar)
  const sobreFondo = e.fondo === '' ? undefined : colorDeTexto(e.fondo)
  const organizador = datos.organizador && `${e.etiqueta} ${datos.organizador}`.trim()
  const columnas = {
    // Centrado en la página mientras quepa entre los dos lados.
    centro: 'minmax(max-content, 1fr) minmax(0, max-content) minmax(max-content, 1fr)',
    izquierda: 'auto minmax(0, 1fr) auto',
    derecha: 'auto minmax(0, 1fr) auto',
  }[e.alineacion]
  return (
    <div style={{ background: e.fondo || undefined, margin: `-${pt(28)} -${pt(28)} 0`, padding: `${pt(28)} ${pt(28)} ${pt(10)}` }}>
      {en('completo').map((x, i) => (
        <img
          key={i} src={urlDeImagen(eventoId, x)} alt="" onLoad={alCargar} className="mx-auto max-w-full object-contain"
          style={{ height: pt(ALTO_COMPLETO[x.tamano]), marginBottom: pt(8) }}
        />
      ))}
      <div className="grid items-start" style={{ gridTemplateColumns: columnas, columnGap: pt(10) }}>
        <Lado fotos={en('izquierda')} eventoId={eventoId} lado="izquierda" alCargar={alCargar} />
        {en('izquierda').length === 0 && <span />}
        <div className={cn('flex min-w-0 flex-col', { izquierda: 'items-start', centro: 'items-center', derecha: 'items-end' }[e.alineacion])}>
          <Lado fotos={en('centro')} eventoId={eventoId} lado="centro" alCargar={alCargar} />
          {e.textos && (
            <div className="w-full" style={{ textAlign: ({ izquierda: 'left', centro: 'center', derecha: 'right' } as const)[e.alineacion] }}>
              <Linea negrita tam={26 * ESCALA_TEXTO[e.titulo_tamano]} avance={28 * ESCALA_TEXTO[e.titulo_tamano]} color={e.titulo_color || (sobreFondo ?? colorSobreBlanco(datos.color))}>
                {datos.titulo || 'Título del bingo'}
              </Linea>
              {datos.subtitulo && (
                <Linea negrita tam={13 * ESCALA_TEXTO[e.subtitulo_tamano]} avance={17 * ESCALA_TEXTO[e.subtitulo_tamano]} color={e.subtitulo_color || (sobreFondo ?? '#121721')}>
                  {datos.subtitulo}
                </Linea>
              )}
              {organizador && (
                <Linea negrita={false} tam={10 * ESCALA_TEXTO[e.organizador_tamano]} avance={14 * ESCALA_TEXTO[e.organizador_tamano]} color={e.organizador_color || (sobreFondo ?? '#5c6675')}>
                  {organizador}
                </Linea>
              )}
            </div>
          )}
        </div>
        <div className="flex min-w-0 items-start justify-self-end" style={{ gap: pt(8) }}>
          <Lado fotos={en('derecha')} eventoId={eventoId} lado="derecha" alCargar={alCargar} />
          {!e.sin_qr && (
            <span title="Aquí se imprime el código QR de cada hoja" className="flex shrink-0 items-center justify-center bg-white text-slate-900" style={{ width: pt(62), height: pt(62) }}>
              <QrCode aria-hidden="true" className="size-full" strokeWidth={1.4} />
            </span>
          )}
        </div>
      </div>
    </div>
  )
}

function Tabla({ numeros, datos, fotos, eventoId }: { numeros: number[]; datos: DatosEvento } & FotosProps) {
  const cabecera: CSSProperties = { background: datos.color, color: colorDeTexto(datos.color) }
  const franja = Math.max(0, ...fotos.map((x) => ALTO_TABLA[x.tamano]))
  return (
    <div className="flex h-full min-h-0 flex-col border-2 border-[#121721]" style={{ containerType: 'inline-size' }}>
      {franja > 0 && (
        <div className="flex min-h-0 basis-0 items-center justify-center" style={{ flexGrow: franja, gap: '1.5cqw', padding: '0.8cqw' }}>
          {fotos.map((x, i) => (
            <img key={i} src={urlDeImagen(eventoId, x)} alt="" className="min-w-0 object-contain" style={{ height: `${(100 * ALTO_TABLA[x.tamano]) / franja}%` }} />
          ))}
        </div>
      )}
      <div className="grid min-h-0 grow-6 basis-0 grid-cols-5 grid-rows-6">
        {['B', 'I', 'N', 'G', 'O'].map((l) => (
          <span key={l} className="flex items-center justify-center font-bold" style={{ ...cabecera, fontSize: '11cqw' }}>
            {l}
          </span>
        ))}
        {numeros.map((n, i) => (
          <span
            key={i}
            className="flex min-w-0 items-center justify-center overflow-hidden border border-[#121721] text-center leading-tight font-bold"
            style={
              i === CENTRO && n === 0
                ? { background: `color-mix(in srgb, ${datos.color} 12%, white)`, fontSize: `${tamanoDelCentro(datos.centro || 'LIBRE', 11)}cqw`, lineHeight: 1.15 }
                : { background: n === 0 ? '#eef0f2' : undefined, fontSize: '11cqw' }
            }
          >
            {n !== 0 ? n : i === CENTRO ? datos.centro || 'LIBRE' : ''}
          </span>
        ))}
      </div>
    </div>
  )
}

interface VistaHojaProps {
  datos: DatosEvento
  /** El del bingo ya guardado, para pedir sus imágenes. */
  eventoId?: number
  /** Hoja real; sin ella se pinta una muestra con números de ejemplo. */
  hoja?: Hoja | null
}

export function VistaHoja({ datos, eventoId, hoja }: VistaHojaProps) {
  const cartones = hoja?.cartones ?? datos.figuras.map((f, i) => cartonDeEjemplo(f, datos.numeros_iguales ? 0 : i))
  const premios = datos.premios.filter((p) => p.trim() !== '')
  const fecha = fechaLarga(datos.fecha)
  const pie = [
    fecha !== '' ? `Fecha: ${fecha}${datos.hora ? ` - ${datos.hora}` : ''}` : datos.hora && `Hora: ${datos.hora}`,
    datos.lugar && `Lugar: ${datos.lugar}`,
    datos.nota && `Nota: ${datos.nota}`,
  ].filter((t) => t !== '')
  return (
    <div style={{ containerType: 'inline-size' }} role="img" aria-label={hoja ? `Hoja ${hoja.numero}` : 'Vista previa de la hoja'}>
      <div
        className="flex aspect-[210/297] flex-col overflow-hidden rounded-sm bg-white text-slate-900 shadow-md ring-1 ring-black/10"
        style={{ padding: '4.7cqw', fontSize: '1.8cqw' }}
      >
        <Cabecera datos={datos} eventoId={eventoId} />
        <div
          className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 font-bold"
          style={{ background: datos.color, color: colorDeTexto(datos.color), padding: '0.8cqw 1.4cqw', marginBottom: '1.6cqw', fontSize: '2.1cqw' }}
        >
          <span className="truncate">{hoja ? `${datos.encabezado.sin_rotulo ? 'Tabla' : 'Hoja'} N.º ${String(hoja.numero).padStart(5, '0')}` : 'MUESTRA - SIN VALOR'}</span>
          <span className="font-normal" style={{ fontSize: '1.6cqw' }}>{hoja && `Código ${hoja.codigo}`}</span>
          <span className="truncate text-right">{datos.valor && `Valor: ${datos.valor}`}</span>
        </div>
        <div className="grid min-h-0 flex-1 auto-rows-fr" style={{ gridTemplateColumns: `repeat(${cartones.length === 1 ? 1 : 2}, 1fr)`, gap: '1.7cqw' }}>
          {cartones.map((c, i) => (
            <div key={i} className="flex min-h-0 min-w-0 flex-col">
              {!datos.encabezado.sin_rotulo && (
                <p className="flex justify-between font-bold" style={{ fontSize: pt(10), lineHeight: pt(13) }}>
                  <span>Tabla {i + 1}</span>
                  {hoja && <span>N.º {String(hoja.numero).padStart(5, '0')}-{i + 1}</span>}
                </p>
              )}
              <div className="min-h-0 flex-1">
                <Tabla
                  numeros={c} datos={datos} eventoId={eventoId}
                  fotos={datos.imagenes.filter((x) => x.lugar === 'tabla' && (x.tabla === 0 || x.tabla === i + 1))}
                />
              </div>
            </div>
          ))}
        </div>
        {premios.length > 0 && (
          <div style={{ marginTop: '1.6cqw' }}>
            <p className="text-center font-bold" style={{ background: `color-mix(in srgb, ${datos.color} 12%, white)`, padding: '0.4cqw' }}>
              PREMIOS
            </p>
            <ol className="grid grid-flow-col grid-cols-2" style={{ gridTemplateRows: `repeat(${Math.ceil(premios.length / 2)}, auto)`, columnGap: '1.6cqw' }}>
              {premios.map((p, i) => (
                <li key={i} className="truncate">{i + 1}. {p}</li>
              ))}
            </ol>
          </div>
        )}
        <div className="font-bold" style={{ marginTop: '1cqw' }}>
          {pie.map((t) => (
            <p key={t} className="truncate">{t}</p>
          ))}
        </div>
      </div>
    </div>
  )
}
