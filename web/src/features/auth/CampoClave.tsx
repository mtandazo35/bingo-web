/**
 * Campo «Contraseña» del formulario de acceso: candado decorativo, botón para mostrar u ocultar (objetivo táctil
 * de 44 px, `aria-pressed`) y aviso de Bloq Mayús. `autocomplete="current-password"`: es la clave que ya existe,
 * no una nueva. El aviso se calcula con `getModifierState('CapsLock')` al pulsar y soltar teclas, y se retira al
 * salir del campo.
 */
import { Eye, EyeOff, Lock } from 'lucide-react'
import { useState } from 'react'
import type { KeyboardEvent } from 'react'
import type { Control } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { AvisoBloqMayus } from './AvisoBloqMayus'
import type { ValoresLogin } from './esquemas'

export function CampoClave({ control }: { control: Control<ValoresLogin> }) {
  const [visible, setVisible] = useState(false)
  const [bloqMayus, setBloqMayus] = useState(false)

  function revisarBloqMayus(evento: KeyboardEvent<HTMLInputElement>) {
    setBloqMayus(evento.getModifierState('CapsLock'))
  }

  return (
    <FormField
      control={control}
      name="clave"
      render={({ field }) => (
        <FormItem>
          <FormLabel>Contraseña</FormLabel>
          <div className="relative">
            <Lock
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-3 my-auto size-4 text-muted-foreground"
            />
            <FormControl>
              <Input
                {...field}
                type={visible ? 'text' : 'password'}
                autoComplete="current-password"
                autoCapitalize="none"
                spellCheck={false}
                className="h-11 pr-12 pl-9"
                onKeyDown={revisarBloqMayus}
                onKeyUp={revisarBloqMayus}
                onBlur={() => {
                  field.onBlur()
                  setBloqMayus(false)
                }}
              />
            </FormControl>
            {/* El botón se ve de 36 px y queda DENTRO del borde del campo (4 px de margen), con el anillo de foco
                hacia dentro (`ring-inset`) para que no pise el borde. El `after:` amplía la zona pulsable a 44 px
                sin cambiar lo que se ve. */}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className={cn(
                'absolute inset-y-0 right-1 my-auto size-9 text-muted-foreground',
                'after:absolute after:-inset-1 hover:text-foreground focus-visible:ring-inset',
              )}
              aria-label="Mostrar contraseña"
              aria-pressed={visible}
              onClick={() => setVisible((actual) => !actual)}
            >
              {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
            </Button>
          </div>
          <AvisoBloqMayus activo={bloqMayus} />
          <FormMessage />
        </FormItem>
      )}
    />
  )
}
