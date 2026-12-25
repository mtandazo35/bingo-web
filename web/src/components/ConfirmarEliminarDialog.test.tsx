import { useState } from 'react'
import { screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import type { EtiquetasDeUso } from '@/lib/uso'
import { crearPuerta, renderizarPantalla } from '@/test/soporte'
import { ConfirmarEliminarDialog } from './ConfirmarEliminarDialog'

const ETIQUETAS: EtiquetasDeUso = {
  pedidos: ['pedido', 'pedidos'],
  etiquetas: ['etiqueta', 'etiquetas'],
}

function Anfitrion({
  eliminar,
  alCerrar,
  etiquetasDeUso = ETIQUETAS,
  descripcion,
  textoAConfirmar,
  etiquetaDelTexto,
}: {
  eliminar: () => Promise<unknown>
  alCerrar?: () => void
  etiquetasDeUso?: EtiquetasDeUso
  descripcion?: string
  textoAConfirmar?: string
  etiquetaDelTexto?: string
}) {
  const [abierto, setAbierto] = useState(true)
  if (!abierto) return <p>Diálogo cerrado</p>
  return (
    <ConfirmarEliminarDialog
      titulo="¿Eliminar el ejemplo “Alfa”?"
      descripcion={descripcion}
      etiquetasDeUso={etiquetasDeUso}
      eliminar={eliminar}
      textoExito="Ejemplo eliminado: Alfa."
      textoAConfirmar={textoAConfirmar}
      etiquetaDelTexto={etiquetaDelTexto}
      alCerrar={() => {
        setAbierto(false)
        alCerrar?.()
      }}
    />
  )
}

const enUso = (uso: unknown) =>
  new ApiError(409, 'ejemplo_en_uso', 'El ejemplo no se puede eliminar porque está en uso.', undefined, { uso })

describe('ConfirmarEliminarDialog', () => {
  it('advierte de que es definitivo y ofrece «Eliminar» y «Cancelar»', async () => {
    renderizarPantalla(<Anfitrion eliminar={() => Promise.resolve()} />)
    const dialogo = await screen.findByRole('alertdialog', { name: '¿Eliminar el ejemplo “Alfa”?' })
    expect(dialogo).toHaveAccessibleDescription('Se borrará de forma definitiva. Esta acción no se puede deshacer.')
    expect(within(dialogo).getByRole('button', { name: 'Eliminar' })).toBeEnabled()
    expect(within(dialogo).getByRole('button', { name: 'Cancelar' })).toBeEnabled()
  })

  it('la descripción se puede cambiar', async () => {
    renderizarPantalla(<Anfitrion eliminar={() => Promise.resolve()} descripcion="Se perderá el historial." />)
    expect(await screen.findByRole('alertdialog')).toHaveAccessibleDescription('Se perderá el historial.')
  })

  it('al confirmar elimina, avisa y se cierra', async () => {
    const eliminar = vi.fn(() => Promise.resolve())
    const alCerrar = vi.fn()
    const { user } = renderizarPantalla(<Anfitrion eliminar={eliminar} alCerrar={alCerrar} />)
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Eliminar' }))

    expect(await screen.findByText('Ejemplo eliminado: Alfa.')).toBeInTheDocument()
    expect(eliminar).toHaveBeenCalledTimes(1)
    expect(alCerrar).toHaveBeenCalledTimes(1)
  })

  it('mientras elimina: «Eliminando…», botones deshabilitados y no se cierra con Escape', async () => {
    const puerta = crearPuerta()
    const alCerrar = vi.fn()
    const { user } = renderizarPantalla(
      <Anfitrion
        alCerrar={alCerrar}
        eliminar={async () => {
          await puerta.cerrada
        }}
      />,
    )
    const dialogo = await screen.findByRole('alertdialog')
    await user.click(within(dialogo).getByRole('button', { name: 'Eliminar' }))

    expect(await within(dialogo).findByRole('button', { name: 'Eliminando…' })).toBeDisabled()
    expect(within(dialogo).getByRole('button', { name: 'Cancelar' })).toBeDisabled()
    await user.keyboard('{Escape}')
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()

    puerta.abrir()
    await screen.findByText('Ejemplo eliminado: Alfa.')
    expect(alCerrar).toHaveBeenCalledTimes(1)
  })

  it('409 _en_uso: explica QUÉ lo usa (con singular y plural) y el diálogo sigue abierto', async () => {
    const eliminar = vi.fn(() => Promise.reject(enUso({ pedidos: 2, etiquetas: 1 })))
    const alCerrar = vi.fn()
    const { user } = renderizarPantalla(<Anfitrion eliminar={eliminar} alCerrar={alCerrar} />)
    const dialogo = await screen.findByRole('alertdialog')
    await user.click(within(dialogo).getByRole('button', { name: 'Eliminar' }))

    const aviso = await within(dialogo).findByRole('alert')
    expect(aviso).toHaveTextContent('El ejemplo no se puede eliminar porque está en uso.')
    expect(aviso).toHaveTextContent('Lo están usando:')
    const items = within(aviso).getAllByRole('listitem').map((li) => li.textContent)
    expect(items).toEqual(['2 pedidos', '1 etiqueta'])
    expect(alCerrar).not.toHaveBeenCalled()
    expect(screen.queryByText('Ejemplo eliminado: Alfa.')).not.toBeInTheDocument()
    // Se puede reintentar (el uso puede haber cambiado).
    expect(within(dialogo).getByRole('button', { name: 'Eliminar' })).toBeEnabled()
  })

  it('una clave de uso sin etiqueta se muestra con su nombre; nunca se oculta', async () => {
    const eliminar = vi.fn(() => Promise.reject(enUso({ filas_anuladas: 5 })))
    const { user } = renderizarPantalla(<Anfitrion eliminar={eliminar} />)
    const dialogo = await screen.findByRole('alertdialog')
    await user.click(within(dialogo).getByRole('button', { name: 'Eliminar' }))
    expect(within(await within(dialogo).findByRole('alert')).getByRole('listitem')).toHaveTextContent(
      '5 filas anuladas',
    )
  })

  it('409 _activo (sin uso): solo el mensaje del servidor, sin lista', async () => {
    const eliminar = vi.fn(() =>
      Promise.reject(new ApiError(409, 'ejemplo_activo', 'El ejemplo está activo: desactívalo antes de eliminarlo.')),
    )
    const { user } = renderizarPantalla(<Anfitrion eliminar={eliminar} />)
    const dialogo = await screen.findByRole('alertdialog')
    await user.click(within(dialogo).getByRole('button', { name: 'Eliminar' }))
    const aviso = await within(dialogo).findByRole('alert')
    expect(aviso).toHaveTextContent('El ejemplo está activo: desactívalo antes de eliminarlo.')
    expect(within(aviso).queryByRole('list')).not.toBeInTheDocument()
    expect(aviso).not.toHaveTextContent('Lo están usando')
  })

  it('409 _protegido, 404 y errores de red: su mensaje', async () => {
    for (const error of [
      new ApiError(409, 'ejemplo_protegido', 'Este ejemplo no se puede eliminar.'),
      new ApiError(404, 'no_encontrado', 'No se encontró lo que buscas.'),
      new ApiError(0, 'sin_conexion', 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.'),
    ]) {
      const { user, unmount } = renderizarPantalla(<Anfitrion eliminar={() => Promise.reject(error)} />)
      const dialogo = await screen.findByRole('alertdialog')
      await user.click(within(dialogo).getByRole('button', { name: 'Eliminar' }))
      expect(await within(dialogo).findByRole('alert')).toHaveTextContent(error.mensaje)
      unmount()
    }
  })

  it('un uso con la forma equivocada (texto, lista, ceros) no rompe: cae al mensaje', async () => {
    for (const uso of ['muchos', ['a'], { a: 0 }, null]) {
      const { user, unmount } = renderizarPantalla(<Anfitrion eliminar={() => Promise.reject(enUso(uso))} />)
      const dialogo = await screen.findByRole('alertdialog')
      await user.click(within(dialogo).getByRole('button', { name: 'Eliminar' }))
      const aviso = await within(dialogo).findByRole('alert')
      expect(aviso).toHaveTextContent('El ejemplo no se puede eliminar porque está en uso.')
      expect(within(aviso).queryByRole('list')).not.toBeInTheDocument()
      unmount()
    }
  })

  it('sin `textoAConfirmar` no hay campo y «Eliminar» está habilitado desde el principio', async () => {
    renderizarPantalla(<Anfitrion eliminar={() => Promise.resolve()} />)
    const dialogo = await screen.findByRole('alertdialog')

    expect(within(dialogo).queryByRole('textbox')).not.toBeInTheDocument()
    expect(within(dialogo).getByRole('button', { name: 'Eliminar' })).toBeEnabled()
    // El foco de siempre: en «Cancelar».
    expect(within(dialogo).getByRole('button', { name: 'Cancelar' })).toHaveFocus()
  })
})

describe('ConfirmarEliminarDialog con `textoAConfirmar`', () => {
  const ETIQUETA = 'Para confirmar, escribe el código del registro'

  function abrir(eliminar: () => Promise<unknown> = () => Promise.resolve(), alCerrar?: () => void) {
    return renderizarPantalla(
      <Anfitrion
        eliminar={eliminar}
        alCerrar={alCerrar}
        textoAConfirmar="COD-001"
        etiquetaDelTexto={ETIQUETA}
      />,
    )
  }

  it('muestra el campo con su rótulo y el texto a escribir, con el foco en él y «Eliminar» deshabilitado', async () => {
    abrir()
    const dialogo = await screen.findByRole('alertdialog', { name: '¿Eliminar el ejemplo “Alfa”?' })
    const campo = within(dialogo).getByRole('textbox', { name: ETIQUETA })

    expect(campo).toHaveFocus()
    expect(campo).toHaveValue('')
    expect(campo).toHaveAccessibleDescription(/COD-001/)
    expect(within(dialogo).getByRole('button', { name: 'Eliminar' })).toBeDisabled()
    expect(within(dialogo).getByRole('button', { name: 'Cancelar' })).toBeEnabled()
  })

  it('usa un rótulo por defecto si no se da uno', async () => {
    renderizarPantalla(<Anfitrion eliminar={() => Promise.resolve()} textoAConfirmar="COD-001" />)
    const dialogo = await screen.findByRole('alertdialog')

    expect(
      within(dialogo).getByRole('textbox', { name: 'Para confirmar, escribe el texto indicado' }),
    ).toBeInTheDocument()
  })

  it('se habilita solo cuando lo escrito coincide, sin distinguir mayúsculas ni espacios en los extremos', async () => {
    const eliminar = vi.fn(() => Promise.resolve())
    const { user } = abrir(eliminar)
    const dialogo = await screen.findByRole('alertdialog')
    const campo = within(dialogo).getByRole('textbox', { name: ETIQUETA })
    const boton = within(dialogo).getByRole('button', { name: 'Eliminar' })

    await user.type(campo, 'cod-00')
    expect(boton).toBeDisabled()
    await user.type(campo, '1')
    expect(boton).toBeEnabled()

    await user.clear(campo)
    await user.type(campo, '   Cod-001  ')
    expect(boton).toBeEnabled()

    // Un texto parecido pero distinto, uno más largo o los espacios de en medio no valen.
    await user.clear(campo)
    await user.type(campo, 'COD-0011')
    expect(boton).toBeDisabled()
    await user.clear(campo)
    await user.type(campo, 'COD 001')
    expect(boton).toBeDisabled()
    await user.clear(campo)
    expect(boton).toBeDisabled()
    expect(eliminar).not.toHaveBeenCalled()
  })

  it('con el texto correcto elimina, avisa y se cierra; no antes', async () => {
    const eliminar = vi.fn(() => Promise.resolve())
    const alCerrar = vi.fn()
    const { user } = abrir(eliminar, alCerrar)
    const dialogo = await screen.findByRole('alertdialog')
    const boton = within(dialogo).getByRole('button', { name: 'Eliminar' })

    // Deshabilitado: pulsarlo no hace nada.
    await user.click(boton)
    expect(eliminar).not.toHaveBeenCalled()

    await user.type(within(dialogo).getByRole('textbox', { name: ETIQUETA }), 'COD-001')
    await user.click(boton)

    expect(await screen.findByText('Ejemplo eliminado: Alfa.')).toBeInTheDocument()
    expect(eliminar).toHaveBeenCalledTimes(1)
    expect(alCerrar).toHaveBeenCalledTimes(1)
  })

  it('mientras elimina deshabilita también el campo y no admite un segundo envío', async () => {
    const puerta = crearPuerta()
    const eliminar = vi.fn(async () => {
      await puerta.cerrada
    })
    const { user } = abrir(eliminar)
    const dialogo = await screen.findByRole('alertdialog')
    await user.type(within(dialogo).getByRole('textbox', { name: ETIQUETA }), 'COD-001')
    await user.click(within(dialogo).getByRole('button', { name: 'Eliminar' }))

    expect(await within(dialogo).findByRole('button', { name: 'Eliminando…' })).toBeDisabled()
    expect(within(dialogo).getByRole('textbox', { name: ETIQUETA })).toBeDisabled()
    expect(within(dialogo).getByRole('button', { name: 'Cancelar' })).toBeDisabled()
    expect(eliminar).toHaveBeenCalledTimes(1)

    puerta.abrir()
    await screen.findByText('Ejemplo eliminado: Alfa.')
    expect(eliminar).toHaveBeenCalledTimes(1)
  })

  it('si el servidor lo rechaza, el diálogo sigue abierto con lo escrito y se puede reintentar', async () => {
    const eliminar = vi.fn(() => Promise.reject(enUso({ pedidos: 1 })))
    const alCerrar = vi.fn()
    const { user } = abrir(eliminar, alCerrar)
    const dialogo = await screen.findByRole('alertdialog')
    await user.type(within(dialogo).getByRole('textbox', { name: ETIQUETA }), 'COD-001')
    await user.click(within(dialogo).getByRole('button', { name: 'Eliminar' }))

    const aviso = await within(dialogo).findByRole('alert')
    expect(aviso).toHaveTextContent('El ejemplo no se puede eliminar porque está en uso.')
    expect(within(aviso).getByRole('listitem')).toHaveTextContent('1 pedido')
    expect(alCerrar).not.toHaveBeenCalled()
    expect(within(dialogo).getByRole('textbox', { name: ETIQUETA })).toHaveValue('COD-001')
    expect(within(dialogo).getByRole('textbox', { name: ETIQUETA })).toBeEnabled()
    expect(within(dialogo).getByRole('button', { name: 'Eliminar' })).toBeEnabled()
  })

  it('cancelar cierra sin eliminar, aunque ya se haya escrito el texto', async () => {
    const eliminar = vi.fn(() => Promise.resolve())
    const alCerrar = vi.fn()
    const { user } = abrir(eliminar, alCerrar)
    const dialogo = await screen.findByRole('alertdialog')
    await user.type(within(dialogo).getByRole('textbox', { name: ETIQUETA }), 'COD-001')

    await user.click(within(dialogo).getByRole('button', { name: 'Cancelar' }))

    expect(alCerrar).toHaveBeenCalledTimes(1)
    expect(eliminar).not.toHaveBeenCalled()
  })

  it('un texto en blanco no se exige: el diálogo no queda sin salida', async () => {
    renderizarPantalla(<Anfitrion eliminar={() => Promise.resolve()} textoAConfirmar="   " />)
    const dialogo = await screen.findByRole('alertdialog')

    expect(within(dialogo).queryByRole('textbox')).not.toBeInTheDocument()
    expect(within(dialogo).getByRole('button', { name: 'Eliminar' })).toBeEnabled()
  })

  it('el texto esperado se pinta como texto, nunca como marcado', async () => {
    renderizarPantalla(
      <Anfitrion eliminar={() => Promise.resolve()} textoAConfirmar="<img src=x onerror=alert(1)>" />,
    )
    const dialogo = await screen.findByRole('alertdialog')

    expect(dialogo).toHaveTextContent('<img src=x onerror=alert(1)>')
    expect(document.querySelector('img')).toBeNull()
  })
})
