/**
 * Disposición de la pantalla de acceso: una sola columna centrada, con el nombre de la aplicación encima de la
 * tarjeta del formulario. Sin logo ni panel de marca: la marca es solo `NOMBRE_APLICACION`.
 *
 * El único `<main>` es el formulario. El selector de tema va arriba a la derecha, en posición absoluta (no desplaza
 * nada), y `main` deja 80 px libres arriba (`pt-20`) para que nunca tape el contenido. En el DOM va DESPUÉS de
 * `<main>`: es un ajuste secundario y, si fuera el primer elemento, quien navega con teclado o lector de pantalla
 * tendría que cruzar sus tres botones cada vez antes de llegar al correo. El orden de Tab queda: correo, clave,
 * «ojo», «Entrar» y, al final, Claro, Oscuro y Sistema.
 *
 * A 390 px: gutter de 16 px, tarjeta a todo el ancho (máximo 448 px) y sin desbordamiento horizontal.
 */
import type { ReactNode } from 'react'
import { SelectorTema } from '@/components/SelectorTema'
import { NOMBRE_APLICACION } from '@/lib/useTituloDeDocumento'
import { cn } from '@/lib/utils'

export function LoginLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-dvh min-w-0 flex-col bg-background">
      <main className="flex flex-1 flex-col items-center justify-center px-4 pt-20 pb-10 sm:px-6">
        <p className="mb-6 max-w-full truncate text-xl font-semibold tracking-tight" title={NOMBRE_APLICACION}>
          {NOMBRE_APLICACION}
        </p>
        <div
          className={cn(
            'w-full max-w-md animate-in duration-500 fade-in slide-in-from-bottom-4',
            'motion-reduce:animate-none',
          )}
        >
          {children}
        </div>
      </main>
      <SelectorTema className="absolute top-4 right-4 w-72 max-w-[calc(100%-2rem)] sm:right-6" />
    </div>
  )
}
