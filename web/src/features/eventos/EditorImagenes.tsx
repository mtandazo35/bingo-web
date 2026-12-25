/** Imágenes de la hoja: cuáles, en qué lado, de qué tamaño y en qué orden. */
import { useRef, useState, type ChangeEvent } from 'react'
import { ArrowDown, ArrowUp, ImagePlus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { SelectNativo } from '@/components/ui/select-nativo'
import { urlDeImagen } from './api'
import { reducirImagen } from './imagen'
import type { ImagenDeHoja, Lugar, Tamano } from './tipos'

const MAX = 10

interface Props {
  imagenes: ImagenDeHoja[]
  /** Tablas por hoja. */
  tablas: number
  eventoId: number | undefined
  alCambiar: (imagenes: ImagenDeHoja[]) => void
}

export function EditorImagenes({ imagenes, tablas, eventoId, alCambiar }: Props) {
  const archivo = useRef<HTMLInputElement>(null)
  const [fallo, setFallo] = useState('')
  const [leyendo, setLeyendo] = useState(false)
  const poner = (i: number, parcial: Partial<ImagenDeHoja>) => alCambiar(imagenes.map((x, j) => (j === i ? { ...x, ...parcial } : x)))
  const mover = (i: number, a: number) => {
    const copia = [...imagenes]
    copia.splice(a, 0, ...copia.splice(i, 1))
    alCambiar(copia)
  }

  async function elegir(e: ChangeEvent<HTMLInputElement>) {
    const elegidas = [...(e.target.files ?? [])]
    e.target.value = ''
    if (elegidas.length === 0) return
    const caben = elegidas.slice(0, MAX - imagenes.length)
    setLeyendo(true)
    setFallo(caben.length < elegidas.length ? `Solo caben ${MAX} imágenes: las demás no se añadieron.` : '')
    try {
      const nuevas = await Promise.all(caben.map(reducirImagen))
      alCambiar([...imagenes, ...nuevas.map((imagen): ImagenDeHoja => ({ imagen, lugar: 'izquierda', tabla: 0, tamano: 'normal' }))])
    } catch {
      setFallo('No se pudo leer una de las imágenes. Usa PNG o JPG.')
    } finally {
      setLeyendo(false)
    }
  }

  return (
    <div className="space-y-3">
      <input ref={archivo} type="file" multiple accept="image/png,image/jpeg" className="sr-only" aria-label="Archivos de imagen" tabIndex={-1} onChange={(e) => void elegir(e)} />
      {imagenes.length > 0 && (
        <ul className="space-y-3">
          {imagenes.map((x, i) => (
            <li key={x.id ?? `${i}-${x.imagen?.length}`} aria-label={`Imagen ${i + 1}`} className="flex flex-wrap items-end gap-3 rounded-lg border p-3">
              {/* Cuadros grises detrás: así se ve una imagen blanca con transparencia. */}
              <img src={urlDeImagen(eventoId, x)} alt="" className="size-16 shrink-0 rounded bg-slate-300 object-contain p-1" />
              <div className="grid min-w-0 flex-1 basis-64 grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor={`img-${i}-lugar`}>Lugar</Label>
                  <SelectNativo id={`img-${i}-lugar`} value={x.lugar} onChange={(e) => poner(i, { lugar: e.target.value as Lugar, tabla: 0 })}>
                    <option value="izquierda">Izquierda</option>
                    <option value="centro">Centro</option>
                    <option value="derecha">Derecha</option>
                    <option value="completo">Todo el ancho</option>
                    <option value="tabla">Sobre las tablas</option>
                  </SelectNativo>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`img-${i}-tamano`}>Tamaño</Label>
                  <SelectNativo id={`img-${i}-tamano`} value={x.tamano} onChange={(e) => poner(i, { tamano: e.target.value as Tamano })}>
                    <option value="chico">Chico</option>
                    <option value="normal">Normal</option>
                    <option value="grande">Grande</option>
                  </SelectNativo>
                </div>
                {x.lugar === 'tabla' && tablas > 1 && (
                  <div className="space-y-1.5">
                    <Label htmlFor={`img-${i}-tabla`}>En qué tabla</Label>
                    <SelectNativo id={`img-${i}-tabla`} value={x.tabla} onChange={(e) => poner(i, { tabla: Number(e.target.value) })}>
                      <option value={0}>En todas</option>
                      {Array.from({ length: tablas }, (_, t) => <option key={t} value={t + 1}>Tabla {t + 1}</option>)}
                    </SelectNativo>
                  </div>
                )}
              </div>
              <div className="flex">
                <Button type="button" variant="ghost" size="icon-sm" disabled={i === 0} aria-label={`Subir la imagen ${i + 1}`} title="Antes" onClick={() => mover(i, i - 1)}><ArrowUp aria-hidden="true" /></Button>
                <Button type="button" variant="ghost" size="icon-sm" disabled={i === imagenes.length - 1} aria-label={`Bajar la imagen ${i + 1}`} title="Después" onClick={() => mover(i, i + 1)}><ArrowDown aria-hidden="true" /></Button>
                <Button type="button" variant="ghost" size="icon-sm" className="text-destructive hover:text-destructive" aria-label={`Quitar la imagen ${i + 1}`} title="Quitar" onClick={() => alCambiar(imagenes.filter((_, j) => j !== i))}><Trash2 aria-hidden="true" /></Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Button type="button" variant="outline" disabled={leyendo || imagenes.length >= MAX} onClick={() => archivo.current?.click()}>
        <ImagePlus aria-hidden="true" />{leyendo ? 'Leyendo…' : 'Añadir imágenes'}
      </Button>
      <p className="text-sm text-muted-foreground">PNG o JPG. Las de un mismo lado salen en este orden, de izquierda a derecha.</p>
      {fallo !== '' && <p role="alert" className="text-sm text-destructive">{fallo}</p>}
    </div>
  )
}
