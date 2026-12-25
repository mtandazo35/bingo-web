/**
 * Comprueba que la pila de formularios que usarán las funcionalidades funciona
 * junta: react-hook-form + zod 4 + @hookform/resolvers + los componentes `Form*`
 * de shadcn. Es la receta de referencia para los formularios de la aplicación.
 */
import { zodResolver } from '@hookform/resolvers/zod'
import { screen } from '@testing-library/react'
import { useForm } from 'react-hook-form'
import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { renderConAplicacion } from '@/test/render'

const esquema = z.object({
  correo: z.string().min(1, 'El correo es obligatorio.').email('El correo no es válido.'),
  nombre: z.string().trim().min(1, 'El nombre es obligatorio.').max(100),
})
type Valores = z.infer<typeof esquema>

function FormularioEjemplo({ alEnviar }: { alEnviar: (valores: Valores) => void }) {
  const formulario = useForm<Valores>({
    resolver: zodResolver(esquema),
    defaultValues: { correo: '', nombre: '' },
  })
  return (
    <Form {...formulario}>
      <form onSubmit={(e) => void formulario.handleSubmit(alEnviar)(e)} noValidate>
        <FormField
          control={formulario.control}
          name="correo"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Correo</FormLabel>
              <FormControl>
                <Input type="email" autoComplete="email" {...field} />
              </FormControl>
              <FormDescription>Con este correo inicias sesión.</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={formulario.control}
          name="nombre"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Nombre</FormLabel>
              <FormControl>
                <Input {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit">Guardar</Button>
      </form>
    </Form>
  )
}

describe('Formulario (react-hook-form + zod + shadcn)', () => {
  it('asocia cada etiqueta con su campo', () => {
    renderConAplicacion(<FormularioEjemplo alEnviar={vi.fn()} />)

    expect(screen.getByLabelText('Correo')).toBeInTheDocument()
    expect(screen.getByLabelText('Nombre')).toBeInTheDocument()
  })

  it('con datos inválidos no envía y anuncia los errores en español', async () => {
    const alEnviar = vi.fn()
    const { user } = renderConAplicacion(<FormularioEjemplo alEnviar={alEnviar} />)

    await user.type(screen.getByLabelText('Correo'), 'esto-no-es-un-correo')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))

    const alertas = await screen.findAllByRole('alert')
    expect(alertas.map((a) => a.textContent)).toEqual([
      'El correo no es válido.',
      'El nombre es obligatorio.',
    ])
    const campo = screen.getByLabelText('Correo')
    expect(campo).toHaveAttribute('aria-invalid', 'true')
    expect(campo).toHaveAccessibleDescription(/El correo no es válido\./)
    expect(alEnviar).not.toHaveBeenCalled()
  })

  it('con datos válidos envía los valores', async () => {
    const alEnviar = vi.fn()
    const { user } = renderConAplicacion(<FormularioEjemplo alEnviar={alEnviar} />)

    await user.type(screen.getByLabelText('Correo'), 'ana@ejemplo.test')
    await user.type(screen.getByLabelText('Nombre'), '  Ana  ')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))

    await vi.waitFor(() => expect(alEnviar).toHaveBeenCalledTimes(1))
    expect(alEnviar.mock.calls[0]?.[0]).toEqual({ correo: 'ana@ejemplo.test', nombre: 'Ana' })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
