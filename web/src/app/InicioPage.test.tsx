import { screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { NOMBRE_APLICACION } from '@/lib/useTituloDeDocumento'
import { crearMe } from '@/test/fixtures'
import { renderConAplicacion } from '@/test/render'
import { server } from '@/test/server'
import { InicioPage } from './InicioPage'

const bingo = (id: number, titulo: string, hojas: number) => ({ id, titulo, hojas, color: '#1e3a5f', fecha: '2027-01-02', hora: '14:00' })
const conBingos = (...items: unknown[]) => server.use(http.get('/api/eventos', () => HttpResponse.json({ items, page: 1, page_size: 3, total: items.length })))

describe('InicioPage', () => {
  it('saluda y ofrece solo los accesos del perfil', async () => {
    conBingos()
    renderConAplicacion(<InicioPage />, { usuario: crearMe({ nombre: 'Rosa', permisos: ['eventos:ver'] }) })

    expect(screen.getByRole('heading', { level: 1, name: 'Inicio' })).toBeInTheDocument()
    expect(await screen.findByText('Hola, Rosa')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Generador de bingos/ })).toHaveAttribute('href', '/eventos')
    for (const n of [/Crear un bingo/, /Iniciar jugada/, /Usuarios/, /Auditoría/]) expect(screen.queryByRole('link', { name: n })).not.toBeInTheDocument()
  })

  it('un bingo con hojas se puede jugar; sin ellas, preparar', async () => {
    conBingos(bingo(2, 'Navidad', 100), bingo(1, 'Barrio', 0))
    renderConAplicacion(<InicioPage />, { usuario: crearMe({ permisos: ['eventos:ver', 'eventos:gestionar'] }) })

    expect(await screen.findByRole('link', { name: 'Jugar Navidad' })).toHaveAttribute('href', '/eventos/2/juego')
    expect(screen.getByRole('link', { name: 'Preparar Barrio' })).toHaveAttribute('href', '/eventos/1')
    expect(screen.getByRole('link', { name: 'Crear un bingo' })).toHaveAttribute('href', '/eventos/nuevo')
  })

  it('el título de la pestaña sigue a la pantalla y se restaura al salir', async () => {
    conBingos()
    document.title = 'Antes'
    const { unmount } = renderConAplicacion(<InicioPage />)
    await waitFor(() => expect(document.title).toBe(`Inicio — ${NOMBRE_APLICACION}`))

    unmount()

    expect(document.title).toBe('Antes')
  })
})
