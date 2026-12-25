import { useVersion } from './api'

/** Pie del menú: «v1.2.0». Si no se pudo saber, no ocupa sitio. */
export function VersionInstalada({ contraido = false }: { contraido?: boolean }) {
  const { data } = useVersion()
  if (data === undefined || contraido) return null
  return (
    <p className="truncate border-t px-6 py-2 text-xs text-muted-foreground" title={data.commit === '' ? undefined : `Versión ${data.version} (${data.commit.slice(0, 7)})`}>
      Versión {data.version}
    </p>
  )
}
