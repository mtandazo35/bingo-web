import { useVersion } from './api'

/** Pie del menú: quién lo hizo y la versión instalada, si se pudo saber. */
export function VersionInstalada({ contraido = false }: { contraido?: boolean }) {
  const { data } = useVersion()
  if (contraido) return null
  return (
    <div className="border-t px-6 py-2 text-xs text-muted-foreground">
      <p className="truncate">Desarrollado por <strong className="font-semibold text-foreground">MAAT</strong></p>
      {data !== undefined && (
        <p className="truncate" title={data.commit === '' ? undefined : `Versión ${data.version} (${data.commit.slice(0, 7)})`}>Versión {data.version}</p>
      )}
    </div>
  )
}
