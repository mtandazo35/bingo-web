/** Nombre, apellido, teléfono y dirección: los mismos campos en el alta, la edición y el perfil. */
import type { Control, FieldPath, FieldValues } from 'react-hook-form'
import { CampoTexto } from '@/components/CamposFormulario'
import type { DatosPersonales } from './tipos'

interface CamposPersonalesProps<T extends FieldValues & DatosPersonales> {
  control: Control<T>
  /** En el perfil el navegador puede ofrecer los datos propios; los de otra persona, no. */
  propios?: boolean
}

export function CamposPersonales<T extends FieldValues & DatosPersonales>({ control, propios = false }: CamposPersonalesProps<T>) {
  const campo = (nombre: keyof DatosPersonales) => nombre as FieldPath<T>
  const auto = (valor: string) => (propios ? valor : 'off')
  return (
    <>
      <CampoTexto control={control} nombre={campo('nombre')} etiqueta="Nombre" autoComplete={auto('given-name')} />
      <CampoTexto control={control} nombre={campo('apellido')} etiqueta="Apellido" autoComplete={auto('family-name')} />
      <CampoTexto control={control} nombre={campo('telefono')} etiqueta="Teléfono (opcional)" type="tel" inputMode="numeric" soloDigitos={10} requerido={false} autoComplete={auto('tel-national')} />
      <CampoTexto control={control} nombre={campo('direccion')} etiqueta="Dirección (opcional)" requerido={false} autoComplete={auto('street-address')} />
    </>
  )
}
