import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { IconoDeAviso, type TonoDeAviso } from './IconoDeAviso'

function Aviso({ tono }: { tono: TonoDeAviso }) {
  return (
    <AlertDialog open>
      <AlertDialogContent>
        <AlertDialogHeader>
          <IconoDeAviso tono={tono} />
          <AlertDialogTitle>Registro guardado</AlertDialogTitle>
          <AlertDialogDescription>El registro quedó guardado.</AlertDialogDescription>
        </AlertDialogHeader>
      </AlertDialogContent>
    </AlertDialog>
  )
}

describe('IconoDeAviso', () => {
  it.each([
    ['ok', 'bg-ok-suave'],
    ['aviso', 'bg-aviso-suave'],
    ['alerta', 'bg-alerta-suave'],
    ['info', 'bg-accent'],
  ] as const)('el tono %s usa el fondo suave de su estado y queda oculto a los lectores', (tono, fondo) => {
    render(<Aviso tono={tono} />)
    const dialogo = screen.getByRole('alertdialog', { name: 'Registro guardado' })
    const icono = dialogo.querySelector(`[data-tono="${tono}"]`)
    expect(icono).not.toBeNull()
    expect(icono).toHaveAttribute('aria-hidden', 'true')
    expect(icono).toHaveClass(fondo)
    expect(icono?.querySelector('svg')).not.toBeNull()
  })

  it('el título sigue diciendo qué pasó: el icono no cambia el nombre accesible', () => {
    render(<Aviso tono="ok" />)
    expect(screen.getByRole('alertdialog', { name: 'Registro guardado' })).toBeInTheDocument()
  })
})
