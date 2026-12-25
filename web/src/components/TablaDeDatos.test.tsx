import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TablaDeDatos, type Columna } from './TablaDeDatos'

interface Fila { id: number; a: string; b: string; c: string }
const columnas: Columna<Fila>[] = [
  { id: 'a', titulo: 'Uno', celda: (f) => f.a, orden: 'a' },
  { id: 'b', titulo: 'Dos', celda: (f) => f.b },
  { id: 'c', titulo: 'Tres', celda: (f) => f.c },
  { id: 'z', titulo: 'Acciones', celda: () => <button type="button">Editar</button>, fija: true },
]
const filas = [{ id: 1, a: 'a1', b: 'b1', c: 'c1' }]
const alOrdenar = vi.fn()
const pintar = (cs = columnas) => render(<TablaDeDatos nombre="prueba" columnas={cs} filas={filas} orden={{ por: 'a', dir: 'asc', alOrdenar }} />)
const titulos = () => screen.getAllByRole('columnheader').map((t) => t.textContent)
const celdas = () => screen.getAllByRole('cell').map((t) => t.textContent)

afterEach(() => {
  localStorage.clear()
  alOrdenar.mockClear()
  vi.restoreAllMocks()
})

/** Cada encabezado mide 100 px, uno tras otro en el orden en que se ven. */
function conMedidas() {
  Element.prototype.setPointerCapture = vi.fn()
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(100)
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const i = [...(this.parentElement?.children ?? [])].indexOf(this)
    return new DOMRect(i * 100, 0, 100, 40)
  })
}
const raton = { pointerType: 'mouse', button: 0, pointerId: 1 }
function arrastrar(el: Element, desde: number, hasta: number, tipo = raton) {
  fireEvent.pointerDown(el, { ...tipo, clientX: desde })
  fireEvent.pointerMove(el, { ...tipo, clientX: hasta })
  fireEvent.pointerUp(el, { ...tipo, clientX: hasta })
}

it('mueve una columna arrastrando, con sus celdas, y lo recuerda', () => {
  conMedidas()
  const { unmount } = pintar()
  arrastrar(screen.getByRole('columnheader', { name: 'Uno' }), 50, 280)
  expect(titulos()).toEqual(['Dos', 'Tres', 'Uno', 'Acciones'])
  expect(celdas()).toEqual(['b1', 'c1', 'a1', 'Editar'])
  unmount()
  pintar()
  expect(titulos()).toEqual(['Dos', 'Tres', 'Uno', 'Acciones'])
})

it('arrastrar no ordena, pero pulsar sí', async () => {
  conMedidas()
  pintar()
  const boton = screen.getByRole('button', { name: 'Uno' })
  arrastrar(boton, 50, 180)
  fireEvent.click(boton)
  expect(alOrdenar).not.toHaveBeenCalled()
  await userEvent.click(screen.getByRole('button', { name: 'Uno' }))
  expect(alOrdenar).toHaveBeenCalledWith('a', 'desc')
})

it('con el dedo se mueve solo desde el asa, y lo cancelado no cambia nada', () => {
  conMedidas()
  pintar()
  const dedo = { ...raton, pointerType: 'touch' }
  arrastrar(screen.getByRole('columnheader', { name: 'Uno' }), 50, 280, dedo)
  expect(titulos()[0]).toBe('Uno')
  const asa = screen.getByRole('columnheader', { name: 'Uno' }).querySelector('[data-asa]')!
  fireEvent.pointerDown(asa, { ...dedo, clientX: 5 })
  fireEvent.pointerMove(asa, { ...dedo, clientX: 280 })
  fireEvent.pointerCancel(asa, dedo)
  expect(titulos()[0]).toBe('Uno')
  arrastrar(asa, 5, 280, dedo)
  expect(titulos()).toEqual(['Dos', 'Tres', 'Uno', 'Acciones'])
})

it('se mueve con el teclado sin perder el foco ni pasar de los extremos', () => {
  pintar()
  const asa = () => screen.getByRole('button', { name: 'Tres' })
  asa().focus()
  fireEvent.keyDown(asa(), { key: 'ArrowRight', altKey: true })
  fireEvent.keyDown(asa(), { key: 'ArrowLeft' })
  expect(titulos()).toEqual(['Uno', 'Dos', 'Tres', 'Acciones'])
  for (let i = 0; i < 3; i++) fireEvent.keyDown(asa(), { key: 'ArrowLeft', altKey: true })
  expect(titulos()).toEqual(['Tres', 'Uno', 'Dos', 'Acciones'])
  expect(asa()).toHaveFocus()
  expect(screen.getByText('Tres: columna 1 de 3')).toBeInTheDocument()
})

it('cambia el ancho por el borde y vuelve al automático con doble clic', () => {
  conMedidas()
  const { container } = pintar()
  const borde = () => container.querySelector('[data-ancho="b"]')!
  arrastrar(borde(), 200, 260)
  const dos = screen.getByRole('columnheader', { name: 'Dos' })
  expect(dos).toHaveStyle({ width: '160px' })
  expect(screen.getByRole('columnheader', { name: 'Uno' })).toHaveStyle({ width: '100px' })
  arrastrar(borde(), 200, -900)
  expect(dos).toHaveStyle({ width: '56px' })
  expect(titulos()[1]).toBe('Dos')
  fireEvent.doubleClick(borde())
  expect(dos.style.width).toBe('')
})

it('oculta columnas menos la última, y restablecer lo deshace', async () => {
  const user = userEvent.setup()
  pintar()
  await user.click(screen.getByRole('button', { name: 'Columnas' }))
  const menu = screen.getByRole('menu')
  await user.click(within(menu).getByRole('menuitemcheckbox', { name: 'Uno' }))
  await user.click(within(menu).getByRole('menuitemcheckbox', { name: 'Dos' }))
  expect(within(menu).getByRole('menuitemcheckbox', { name: 'Tres' })).toHaveAttribute('aria-disabled', 'true')
  await user.click(within(menu).getByRole('menuitem', { name: 'Restablecer columnas' }))
  expect(titulos()).toEqual(['Uno', 'Dos', 'Tres', 'Acciones'])
  expect(localStorage).toHaveLength(0)
})
