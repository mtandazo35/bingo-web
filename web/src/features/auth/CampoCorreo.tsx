/**
 * Campo «Correo electrónico» del formulario de acceso. `autocomplete="username"` para que el gestor de contraseñas
 * del navegador lo reconozca como el usuario; el icono es solo adorno.
 */
import { Mail } from 'lucide-react'
import type { Control } from 'react-hook-form'
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import type { ValoresLogin } from './esquemas'

export function CampoCorreo({ control }: { control: Control<ValoresLogin> }) {
  return (
    <FormField
      control={control}
      name="correo"
      render={({ field }) => (
        <FormItem>
          <FormLabel>Correo electrónico</FormLabel>
          <div className="relative">
            <Mail
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-3 my-auto size-4 text-muted-foreground"
            />
            <FormControl>
              <Input
                {...field}
                type="email"
                inputMode="email"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                className="h-11 pl-9"
              />
            </FormControl>
          </div>
          <FormMessage />
        </FormItem>
      )}
    />
  )
}
