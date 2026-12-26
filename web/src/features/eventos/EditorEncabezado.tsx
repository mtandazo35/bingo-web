/** Aspecto de la parte de arriba de la hoja: alineación, fondo y tamaño y color de cada texto. */
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SelectNativo } from '@/components/ui/select-nativo'
import type { Encabezado, Lado, Tamano } from './tipos'

const TEXTOS = [
  { clave: 'titulo', nombre: 'Título' },
  { clave: 'subtitulo', nombre: 'Subtítulo' },
  { clave: 'organizador', nombre: 'Organizador' },
] as const

/** Un color que puede quedar en automático (vacío). */
function ColorOpcional({ id, etiqueta, valor, vacio, alCambiar }: { id: string; etiqueta: string; valor: string; vacio: string; alCambiar: (v: string) => void }) {
  return (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={id}>{etiqueta}</Label>
      <div className="flex items-center gap-2">
        {valor === '' ? (
          <Button id={id} type="button" variant="outline" className="w-full font-normal" onClick={() => alCambiar('#1e3a5f')}>{vacio}</Button>
        ) : (
          <>
            <Input id={id} type="color" value={valor} onChange={(e) => alCambiar(e.target.value)} className="min-w-0 flex-1 p-1" />
            <Button type="button" variant="ghost" size="sm" aria-label={`Quitar: ${etiqueta}`} onClick={() => alCambiar('')}>Quitar</Button>
          </>
        )}
      </div>
    </div>
  )
}

export function EditorEncabezado({ valor, alCambiar }: { valor: Encabezado; alCambiar: (e: Encabezado) => void }) {
  const poner = (parcial: Partial<Encabezado>) => alCambiar({ ...valor, ...parcial })
  return (
    <fieldset className="space-y-4 border-t pt-4">
      <legend className="sr-only">Estilo del encabezado</legend>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="enc-alineacion">Alineación</Label>
          <SelectNativo id="enc-alineacion" value={valor.alineacion} onChange={(e) => poner({ alineacion: e.target.value as Lado })}>
            <option value="izquierda">Izquierda</option>
            <option value="centro">Centro</option>
            <option value="derecha">Derecha</option>
          </SelectNativo>
        </div>
        <ColorOpcional id="enc-fondo" etiqueta="Fondo del encabezado" valor={valor.fondo} vacio="Sin fondo" alCambiar={(fondo) => poner({ fondo })} />
        <div className="space-y-1.5">
          <Label htmlFor="enc-etiqueta">Antes del organizador</Label>
          <Input id="enc-etiqueta" maxLength={30} value={valor.etiqueta} onChange={(e) => poner({ etiqueta: e.target.value })} />
        </div>
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-primary" checked={valor.textos} onChange={(e) => poner({ textos: e.target.checked })} />
        <span>Imprimir título, subtítulo y organizador <span className="text-muted-foreground">(quítalo si ya van dentro de una imagen)</span></span>
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-primary" checked={!valor.sin_qr} onChange={(e) => poner({ sin_qr: !e.target.checked })} />
        <span>Imprimir el código QR <span className="text-muted-foreground">(sin él, los cartones se comprueban por su número)</span></span>
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-primary" checked={!valor.sin_rotulo} onChange={(e) => poner({ sin_rotulo: !e.target.checked })} />
        <span>Imprimir «Tabla 1», «Tabla 2»… encima de cada una <span className="text-muted-foreground">(quítalo si toda la hoja es una sola tabla con varias jugadas: su número sale una vez, arriba)</span></span>
      </label>
      {valor.textos && (
        <div className="grid gap-x-4 gap-y-3 sm:grid-cols-3">
          {TEXTOS.map(({ clave, nombre }) => (
            <div key={clave} className="grid grid-cols-2 gap-3 sm:grid-cols-1">
              <div className="space-y-1.5">
                <Label htmlFor={`enc-${clave}-tamano`}>{nombre}: tamaño</Label>
                <SelectNativo id={`enc-${clave}-tamano`} value={valor[`${clave}_tamano`]} onChange={(e) => poner({ [`${clave}_tamano`]: e.target.value as Tamano })}>
                  <option value="chico">Chico</option>
                  <option value="normal">Normal</option>
                  <option value="grande">Grande</option>
                </SelectNativo>
              </div>
              <ColorOpcional id={`enc-${clave}-color`} etiqueta={`${nombre}: color`} valor={valor[`${clave}_color`]} vacio="Automático" alCambiar={(c) => poner({ [`${clave}_color`]: c })} />
            </div>
          ))}
        </div>
      )}
    </fieldset>
  )
}
