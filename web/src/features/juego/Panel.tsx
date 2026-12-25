import type { ReactNode } from 'react'

export function Panel({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-xl border bg-card p-4 sm:p-5">
      <h2 className="font-semibold">{titulo}</h2>
      {children}
    </section>
  )
}
