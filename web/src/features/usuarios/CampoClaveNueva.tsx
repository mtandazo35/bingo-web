/** Campo de contraseña nueva o actual, con botón para verla. Se usa en el alta, al fijar una clave y en el perfil. */
import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import type { Control, FieldPath, FieldValues } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'

interface CampoClaveNuevaProps<T extends FieldValues> {
  control: Control<T>
  nombre: FieldPath<T>
  etiqueta: string
  descripcion?: string
  autoComplete?: 'new-password' | 'current-password'
}

export function CampoClaveNueva<T extends FieldValues>({
  control,
  nombre,
  etiqueta,
  descripcion,
  autoComplete = 'new-password',
}: CampoClaveNuevaProps<T>) {
  const [visible, setVisible] = useState(false)
  return (
    <FormField
      control={control}
      name={nombre}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{etiqueta}</FormLabel>
          <div className="relative">
            <FormControl>
              <Input
                {...field}
                type={visible ? 'text' : 'password'}
                autoComplete={autoComplete}
                autoCapitalize="none"
                spellCheck={false}
                aria-required
                className="pr-11"
              />
            </FormControl>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="absolute inset-y-0 right-1 my-auto size-7 text-muted-foreground after:absolute after:-inset-2"
              aria-label={`Mostrar: ${etiqueta.toLowerCase()}`}
              aria-pressed={visible}
              onClick={() => setVisible((v) => !v)}
            >
              {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
            </Button>
          </div>
          {descripcion !== undefined && <FormDescription>{descripcion}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  )
}
