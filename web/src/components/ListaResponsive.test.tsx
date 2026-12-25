import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ariaSort } from '@/lib/tabla'
import { DatoDeTarjeta, EncabezadoOrdenable, TextoTruncado } from './ListaResponsive'

interface Fila {
  id: number
  nombre: string
}

const columnas: ColumnDef<Fila>[] = [
  {
    id: 'nombre',
    accessorKey: 'nombre',
    header: ({ column }) => <EncabezadoOrdenable column={column} etiqueta="Nombre" />,
    sortDescFirst: false,
  },
  { id: 'id', accessorKey: 'id', header: 'Número', enableSorting: false },
]

/** Una tabla mínima con orden manual, como las de los módulos. */
function TablaDePrueba({ alOrdenar }: { alOrdenar?: (s: SortingState) => void }) {
  const [sorting, setSorting] = useState<SortingState>([])
  const tabla = useReactTable({
    data: [{ id: 1, nombre: 'Norte' }],
    columns: columnas,
    state: { sorting },
    onSortingChange: (u) => {
      const siguiente = typeof u === 'function' ? u(sorting) : u
      setSorting(siguiente)
      alOrdenar?.(siguiente)
    },
    manualSorting: true,
    getCoreRowModel: getCoreRowModel(),
  })
  return (
    <Table>
      <TableHeader>
        {tabla.getHeaderGroups().map((g) => (
          <TableRow key={g.id}>
            {g.headers.map((h) => (
              <TableHead key={h.id} aria-sort={h.column.getCanSort() ? ariaSort(h.column.getIsSorted()) : undefined}>
                {flexRender(h.column.columnDef.header, h.getContext())}
              </TableHead>
            ))}
          </TableRow>
        ))}
      </TableHeader>
      <TableBody>
        {tabla.getRowModel().rows.map((f) => (
          <TableRow key={f.id}>
            {f.getVisibleCells().map((c) => (
              <TableCell key={c.id}>{flexRender(c.column.columnDef.cell, c.getContext())}</TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

describe('EncabezadoOrdenable', () => {
  it('es un botón que ordena: asc, luego desc, luego sin orden, con aria-sort en el encabezado', async () => {
    const pedidos: SortingState[] = []
    const user = userEvent.setup()
    render(<TablaDePrueba alOrdenar={(s) => pedidos.push(s)} />)
    const encabezado = screen.getByRole('columnheader', { name: 'Nombre' })
    expect(encabezado).toHaveAttribute('aria-sort', 'none')

    await user.click(screen.getByRole('button', { name: 'Nombre' }))
    expect(encabezado).toHaveAttribute('aria-sort', 'ascending')
    await user.click(screen.getByRole('button', { name: 'Nombre' }))
    expect(encabezado).toHaveAttribute('aria-sort', 'descending')
    await user.click(screen.getByRole('button', { name: 'Nombre' }))
    expect(encabezado).toHaveAttribute('aria-sort', 'none')

    expect(pedidos).toEqual([[{ id: 'nombre', desc: false }], [{ id: 'nombre', desc: true }], []])
  })

  it('las columnas que no se ordenan no llevan aria-sort ni botón', () => {
    render(<TablaDePrueba />)
    const encabezado = screen.getByRole('columnheader', { name: 'Número' })
    expect(encabezado).not.toHaveAttribute('aria-sort')
    expect(within(encabezado).queryByRole('button')).not.toBeInTheDocument()
  })

  it('el icono es decorativo y el botón mide 44 px con puntero táctil', () => {
    const { container } = render(<TablaDePrueba />)
    expect(container.querySelector('button svg')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByRole('button', { name: 'Nombre' })).toHaveClass('pointer-coarse:h-11')
  })
})

describe('TextoTruncado', () => {
  it('trunca con CSS pero conserva el valor completo en title', () => {
    render(<TextoTruncado texto="una-direccion-larguisima-sin-espacios" ancho="max-w-32" />)
    const texto = screen.getByText('una-direccion-larguisima-sin-espacios')
    expect(texto).toHaveAttribute('title', 'una-direccion-larguisima-sin-espacios')
    expect(texto).toHaveClass('truncate', 'max-w-32')
  })
})

describe('DatoDeTarjeta', () => {
  it('es un par dt/dd; con `ancho` ocupa las dos columnas', () => {
    const { container } = render(
      <dl>
        <DatoDeTarjeta etiqueta="Código">COD-001</DatoDeTarjeta>
        <DatoDeTarjeta etiqueta="Creado" ancho>
          hoy
        </DatoDeTarjeta>
      </dl>,
    )
    const terminos = container.querySelectorAll('dt')
    expect(Array.from(terminos).map((t) => t.textContent)).toEqual(['Código', 'Creado'])
    expect(screen.getByText('COD-001').tagName).toBe('DD')
    expect(screen.getByText('hoy').parentElement).toHaveClass('col-span-2')
    expect(screen.getByText('COD-001').parentElement).not.toHaveClass('col-span-2')
  })
})
