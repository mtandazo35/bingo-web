/**
 * Vista de una hoja en pantalla, con la misma distribución que el PDF (`api/internal/hojapdf`). Todo se mide en `cqw`
 * (ancho del papel), así se ve igual a cualquier tamaño. El papel es blanco también con el tema oscuro.
 */
import type { CSSProperties } from 'react'
import { cartonDeEjemplo, CENTRO } from './figuras'
import { colorDeTexto, colorSobreBlanco, fechaLarga, tamanoDelCentro } from './papel'
import type { DatosEvento, Hoja } from './tipos'

function Tabla({ numeros, datos }: { numeros: number[]; datos: DatosEvento }) {
  const cabecera: CSSProperties = { background: datos.color, color: colorDeTexto(datos.color) }
  return (
    <div className="grid h-full min-h-0 grid-cols-5 grid-rows-6 border-2" style={{ borderColor: datos.color, containerType: 'inline-size' }}>
      {['B', 'I', 'N', 'G', 'O'].map((l) => (
        <span key={l} className="flex items-center justify-center font-bold" style={{ ...cabecera, fontSize: '11cqw' }}>
          {l}
        </span>
      ))}
      {numeros.map((n, i) => (
        <span
          key={i}
          className="flex min-w-0 items-center justify-center overflow-hidden border border-slate-500 text-center leading-tight font-bold"
          style={
            i === CENTRO
              ? { background: `color-mix(in srgb, ${datos.color} 12%, white)`, fontSize: `${tamanoDelCentro(datos.centro || 'LIBRE', 11)}cqw`, lineHeight: 1.15 }
              : { background: n === 0 ? '#eef0f2' : undefined, fontSize: '11cqw' }
          }
        >
          {i === CENTRO ? datos.centro || 'LIBRE' : n === 0 ? '' : n}
        </span>
      ))}
    </div>
  )
}

interface VistaHojaProps {
  datos: DatosEvento
  logo?: string | null
  /** Hoja real; sin ella se pinta una muestra con números de ejemplo. */
  hoja?: Hoja | null
}

export function VistaHoja({ datos, logo, hoja }: VistaHojaProps) {
  const cartones = hoja?.cartones ?? datos.figuras.map((f, i) => cartonDeEjemplo(f, i))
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
        <div className="relative text-center" style={{ minHeight: logo ? '10.4cqw' : undefined }}>
          {logo && (
            <img src={logo} alt="" className="absolute top-0 left-0 object-contain object-left-top" style={{ maxWidth: '15cqw', maxHeight: '10.4cqw' }} />
          )}
          <div style={{ paddingInline: logo ? '16cqw' : undefined }}>
            <p className="truncate leading-tight font-bold" style={{ color: colorSobreBlanco(datos.color), fontSize: '4.2cqw' }}>
              {datos.titulo || 'Título del bingo'}
            </p>
            {datos.subtitulo && <p className="truncate font-bold" style={{ fontSize: '2.2cqw' }}>{datos.subtitulo}</p>}
            {datos.organizador && <p className="truncate text-slate-600">Organiza: {datos.organizador}</p>}
          </div>
        </div>
        <div
          className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 font-bold"
          style={{ background: datos.color, color: colorDeTexto(datos.color), padding: '0.8cqw 1.4cqw', marginBlock: '1.6cqw', fontSize: '2.1cqw' }}
        >
          <span className="truncate">{hoja ? `Hoja N.º ${String(hoja.numero).padStart(5, '0')}` : 'MUESTRA - SIN VALOR'}</span>
          <span className="font-normal" style={{ fontSize: '1.6cqw' }}>{hoja && `Código ${hoja.codigo}`}</span>
          <span className="truncate text-right">{datos.valor && `Valor: ${datos.valor}`}</span>
        </div>
        <div className="grid min-h-0 flex-1 auto-rows-fr" style={{ gridTemplateColumns: `repeat(${cartones.length === 1 ? 1 : 2}, 1fr)`, gap: '2.3cqw' }}>
          {cartones.map((c, i) => (
            <Tabla key={i} numeros={c} datos={datos} />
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
