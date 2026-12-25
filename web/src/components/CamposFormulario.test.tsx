import { useEffect } from 'react'
import { screen } from '@testing-library/react'
import { useForm } from 'react-hook-form'
import { describe, expect, it, vi } from 'vitest'
import { Form } from '@/components/ui/form'
import { renderConAplicacion } from '@/test/render'
import { CampoSelect, CampoTexto, type CargaCatalogo, type OpcionSelect } from './CamposFormulario'

interface Valores {
  nombre: string
  codigo: string
  rol: string
}

const OPCIONES: readonly OpcionSelect[] = [
  { valor: '1', etiqueta: 'Administrador' },
  { valor: '2', etiqueta: 'Operador' },
]

interface Props {
  requerido?: boolean
  carga?: CargaCatalogo
  errorEnNombre?: string
}

function Prueba({ requerido, carga, errorEnNombre }: Props) {
  const formulario = useForm<Valores>({ defaultValues: { nombre: 'Ana', codigo: '', rol: '' } })
  const { setError } = formulario
  useEffect(() => {
    if (errorEnNombre !== undefined) setError('nombre', { type: 'server', message: errorEnNombre })
  }, [errorEnNombre, setError])
  return (
    <Form {...formulario}>
      <form aria-label="Prueba">
        <CampoTexto
          control={formulario.control}
          nombre="nombre"
          etiqueta="Nombre"
          descripcion="Como en el documento."
          requerido={requerido}
          autoComplete="off"
        />
        <CampoTexto
          control={formulario.control}
          nombre="codigo"
          etiqueta="Código"
          type="tel"
          inputMode="numeric"
          requerido={false}
          soloDigitos={6}
        />
        <CampoSelect
          control={formulario.control}
          nombre="rol"
          etiqueta="Rol"
          opciones={OPCIONES}
          placeholder="Elige un rol"
          carga={carga}
          catalogo="los roles"
        />
      </form>
    </Form>
  )
}

describe('CampoTexto', () => {
  it('la etiqueta está asociada al campo, que muestra su valor y es obligatorio por defecto', () => {
    renderConAplicacion(<Prueba />)
    const campo = screen.getByLabelText('Nombre')
    expect(campo).toHaveValue('Ana')
    expect(campo).toHaveAttribute('aria-required', 'true')
    expect(campo).toHaveAttribute('autocomplete', 'off')
  })

  it('requerido={false} lo marca como opcional y type/inputMode llegan al <input>', () => {
    renderConAplicacion(<Prueba />)
    const codigo = screen.getByLabelText('Código')
    expect(codigo).toHaveAttribute('aria-required', 'false')
    expect(codigo).toHaveAttribute('type', 'tel')
    expect(codigo).toHaveAttribute('inputmode', 'numeric')
  })

  it('soloDigitos descarta letras, espacios y signos, y no deja pasar de la cantidad indicada', async () => {
    const { user } = renderConAplicacion(<Prueba />)
    const codigo = screen.getByLabelText('Código')
    await user.type(codigo, '12a3-4 5x67890')
    expect(codigo).toHaveValue('123456')
    await user.clear(codigo)
    await user.click(codigo)
    await user.paste('98 76-54 32')
    // Lo pegado se limpia entero antes de aplicar el tope: no se corta por la mitad.
    expect(codigo).toHaveValue('987654')
  })

  it('sin soloDigitos el campo admite cualquier texto', async () => {
    const { user } = renderConAplicacion(<Prueba />)
    const nombre = screen.getByLabelText('Nombre')
    await user.clear(nombre)
    await user.type(nombre, 'Ana 2')
    expect(nombre).toHaveValue('Ana 2')
  })

  it('la descripción acompaña al campo (aria-describedby)', () => {
    renderConAplicacion(<Prueba />)
    expect(screen.getByLabelText('Nombre')).toHaveAccessibleDescription('Como en el documento.')
  })

  it('un error se anuncia con role="alert", marca el campo como inválido y se suma a su descripción', () => {
    renderConAplicacion(<Prueba errorEnNombre="El nombre es obligatorio." />)
    const campo = screen.getByLabelText('Nombre')
    expect(campo).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('alert')).toHaveTextContent('El nombre es obligatorio.')
    expect(campo).toHaveAccessibleDescription('Como en el documento. El nombre es obligatorio.')
  })

  it('se puede escribir', async () => {
    const { user } = renderConAplicacion(<Prueba />)
    const campo = screen.getByLabelText('Nombre')
    await user.clear(campo)
    await user.type(campo, 'Luis')
    expect(campo).toHaveValue('Luis')
  })
})

describe('CampoSelect', () => {
  it('muestra la pista y deja elegir una opción', async () => {
    const { user } = renderConAplicacion(<Prueba />)
    const selector = screen.getByRole('combobox', { name: 'Rol' })
    expect(selector).toHaveTextContent('Elige un rol')
    expect(selector).toHaveAttribute('aria-required', 'true')

    await user.click(selector)
    await user.click(await screen.findByRole('option', { name: 'Operador' }))
    expect(screen.getByRole('combobox', { name: 'Rol' })).toHaveTextContent('Operador')
  })

  it('mientras el catálogo carga está deshabilitado y dice «Cargando…»', () => {
    renderConAplicacion(<Prueba carga={{ cargando: true, fallo: false, reintentar: vi.fn() }} />)
    const selector = screen.getByRole('combobox', { name: 'Rol' })
    expect(selector).toBeDisabled()
    expect(selector).toHaveTextContent('Cargando…')
  })

  it('si el catálogo falla avisa con role="alert" y «Reintentar» lo vuelve a pedir', async () => {
    const reintentar = vi.fn()
    const { user } = renderConAplicacion(<Prueba carga={{ cargando: false, fallo: true, reintentar }} />)
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudieron cargar los roles.')
    await user.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(reintentar).toHaveBeenCalledTimes(1)
  })
})
