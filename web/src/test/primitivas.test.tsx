/**
 * Humo de las primitivas de shadcn/Radix en jsdom: confirma que las simulaciones
 * de `src/test/setup.ts` bastan para que diálogos, selectores, menús y avisos
 * puedan probarse con user-event en las funcionalidades.
 */
import { screen, waitFor, within } from '@testing-library/react'
import { toast } from 'sonner'
import { describe, expect, it, vi } from 'vitest'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Toaster } from '@/components/ui/sonner'
import { Switch } from '@/components/ui/switch'
import { renderConAplicacion } from '@/test/render'

describe('primitivas de shadcn en jsdom', () => {
  it('Dialog: se abre y se cierra con Escape', async () => {
    const { user } = renderConAplicacion(
      <Dialog>
        <DialogTrigger asChild>
          <Button>Abrir</Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar usuario</DialogTitle>
            <DialogDescription>Cambia los datos y guarda.</DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>,
    )

    await user.click(screen.getByRole('button', { name: 'Abrir' }))
    expect(await screen.findByRole('dialog', { name: 'Editar usuario' })).toBeInTheDocument()

    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('AlertDialog: confirmar ejecuta la acción y cancelar no', async () => {
    const alConfirmar = vi.fn()
    const { user } = renderConAplicacion(
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button>Desactivar</Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Desactivar el usuario?</AlertDialogTitle>
            <AlertDialogDescription>Podrás restaurarlo después.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={alConfirmar}>Desactivar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>,
    )

    await user.click(screen.getByRole('button', { name: 'Desactivar' }))
    const cuadro = await screen.findByRole('alertdialog')
    await user.click(within(cuadro).getByRole('button', { name: 'Cancelar' }))
    expect(alConfirmar).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Desactivar' }))
    const cuadro2 = await screen.findByRole('alertdialog')
    await user.click(within(cuadro2).getByRole('button', { name: 'Desactivar' }))
    expect(alConfirmar).toHaveBeenCalledTimes(1)
  })

  it('Select: permite elegir una opción', async () => {
    const alCambiar = vi.fn()
    const { user } = renderConAplicacion(
      <Select onValueChange={alCambiar}>
        <SelectTrigger aria-label="Rol">
          <SelectValue placeholder="Elige un rol" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="1">Administrador</SelectItem>
          <SelectItem value="2">Secretario(a)</SelectItem>
        </SelectContent>
      </Select>,
    )

    await user.click(screen.getByRole('combobox', { name: 'Rol' }))
    await user.click(await screen.findByRole('option', { name: 'Secretario(a)' }))

    expect(alCambiar).toHaveBeenCalledWith('2')
    expect(screen.getByRole('combobox', { name: 'Rol' })).toHaveTextContent('Secretario(a)')
  })

  it('DropdownMenu: ejecuta la opción elegida', async () => {
    const alElegir = vi.fn()
    const { user } = renderConAplicacion(
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button>Acciones</Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onSelect={alElegir}>Editar</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    )

    await user.click(screen.getByRole('button', { name: 'Acciones' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Editar' }))

    expect(alElegir).toHaveBeenCalledTimes(1)
  })

  it('Checkbox y Switch: se marcan con el ratón y reflejan su estado', async () => {
    const { user } = renderConAplicacion(
      <div>
        <Checkbox id="acepto" />
        <Label htmlFor="acepto">Acepto</Label>
        <Switch id="activo" aria-label="Activo" />
      </div>,
    )

    const casilla = screen.getByRole('checkbox', { name: 'Acepto' })
    const interruptor = screen.getByRole('switch', { name: 'Activo' })
    expect(casilla).not.toBeChecked()
    expect(interruptor).not.toBeChecked()

    await user.click(casilla)
    await user.click(interruptor)

    expect(casilla).toBeChecked()
    expect(interruptor).toBeChecked()
  })

  it('Sonner: un aviso aparece en pantalla', async () => {
    renderConAplicacion(<Toaster />)

    toast.success('Usuario guardado')

    expect(await screen.findByText('Usuario guardado')).toBeInTheDocument()
  })
})
