import { Route, Routes, useNavigate } from 'react-router'
import { screen } from '@testing-library/react'
import { http } from 'msw'
import { toast } from 'sonner'
import { describe, expect, it } from 'vitest'
import { Toaster } from '@/components/ui/sonner'
import { apiFetch, ApiError } from '@/lib/api'
import { meOperador } from './fixtures'
import { renderConAplicacion } from './render'
import { server } from './server'
import { crearPuerta, errorApi, renderizarPantalla, ubicacionActual } from './soporte'

describe('errorApi', () => {
  it('fabrica el formato único del servidor: código, mensaje, campos y campos propios', async () => {
    server.use(
      http.get('/api/x', () =>
        errorApi(409, 'zona_en_uso', 'En uso.', { a: 'b' }, { uso: { contratos: 2 }, existente_id: 3 }),
      ),
    )
    const error = await apiFetch('/api/x').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({
      status: 409,
      codigo: 'zona_en_uso',
      mensaje: 'En uso.',
      campos: { a: 'b' },
      extra: { uso: { contratos: 2 }, existente_id: 3 },
    })
  })

  it('sin campos ni extras es un error mínimo', async () => {
    server.use(http.get('/api/y', () => errorApi(404, 'no_encontrado', 'No existe.')))
    const error = await apiFetch('/api/y').catch((e: unknown) => e)
    expect(error).toMatchObject({ status: 404, codigo: 'no_encontrado', campos: undefined, extra: undefined })
  })
})

describe('crearPuerta', () => {
  it('la promesa no se resuelve hasta que la prueba abre la puerta', async () => {
    const puerta = crearPuerta()
    let resuelta = false
    void puerta.cerrada.then(() => {
      resuelta = true
    })
    await Promise.resolve()
    expect(resuelta).toBe(false)
    puerta.abrir()
    await puerta.cerrada
    expect(resuelta).toBe(true)
  })
})

function IrA() {
  const navegar = useNavigate()
  return (
    <button type="button" onClick={() => void navegar('/otra?q=norte')}>
      Ir
    </button>
  )
}

describe('renderizarPantalla y ubicacionActual', () => {
  it('monta las rutas con la sonda de la URL, como administrador por defecto', async () => {
    const { user, auth } = renderizarPantalla(
      <Routes>
        <Route path="/" element={<IrA />} />
        <Route path="/otra" element={<p>Otra pantalla</p>} />
      </Routes>,
    )
    expect(auth.usuario?.rol).toBe(1)
    expect(ubicacionActual()).toBe('/')
    await user.click(screen.getByRole('button', { name: 'Ir' }))
    expect(await screen.findByText('Otra pantalla')).toBeInTheDocument()
    expect(ubicacionActual()).toBe('/otra?q=norte')
  })

  it('admite otra persona y otra ruta inicial', () => {
    const { auth } = renderizarPantalla(<p>Hola</p>, { usuario: meOperador, ruta: '/zonas?estado=todos' })
    expect(auth.usuario?.rol).toBe(2)
    expect(ubicacionActual()).toBe('/zonas?estado=todos')
  })

  it('un aviso (toast) que quedó de una prueba anterior no reaparece (toast.dismiss antes de montar)', async () => {
    // Sonner guarda los avisos en un almacén global y los reproduce al montarse un `Toaster`:
    // el de una mutación que termina cuando la pantalla ya se desmontó se «colaría» en la
    // siguiente prueba. Aquí el aviso se crea con ningún `Toaster` montado, como en ese caso.
    toast.success('Aviso huérfano de la prueba anterior')

    renderizarPantalla(<p>Dos</p>)

    // Los avisos de la propia prueba sí se ven; y cuando ya se ve este, un huérfano reproducido
    // (que Sonner entrega antes) también estaría en pantalla.
    toast.success('Aviso de esta prueba')
    expect(await screen.findByText('Aviso de esta prueba')).toBeInTheDocument()
    expect(screen.queryByText('Aviso huérfano de la prueba anterior')).not.toBeInTheDocument()
  })

  it('sin ese toast.dismiss el aviso huérfano reaparecería (la sonda del problema)', async () => {
    toast.success('Aviso huérfano sin limpiar')
    renderConAplicacion(<Toaster />)
    expect(await screen.findByText('Aviso huérfano sin limpiar')).toBeInTheDocument()
    toast.dismiss()
  })
})
