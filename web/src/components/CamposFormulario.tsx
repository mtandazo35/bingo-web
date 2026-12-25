/**
 * Campos reutilizables de los formularios de TODOS los módulos, construidos sobre los componentes `Form*` de
 * shadcn. Cada campo ya trae lo necesario para ser accesible: etiqueta asociada (`htmlFor`), `aria-invalid`,
 * `aria-describedby` (descripción y mensaje de error) y el mensaje con `role="alert"`.
 */
import type { ComponentProps } from 'react'
import type { Control, FieldPath, FieldValues } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

/** Deja solo los dígitos ASCII de `texto`, recortados a `maximo`. */
function soloLosDigitos(texto: string, maximo: number): string {
  return texto.replace(/[^0-9]/g, '').slice(0, maximo)
}

interface CampoTextoProps<T extends FieldValues> {
  control: Control<T>
  nombre: FieldPath<T>
  etiqueta: string
  descripcion?: string
  type?: 'text' | 'email' | 'tel' | 'password'
  autoComplete?: string
  inputMode?: ComponentProps<'input'>['inputMode']
  /** Por defecto `true` (campo obligatorio, `aria-required`); `false` para los opcionales. */
  requerido?: boolean
  /**
   * Si se indica, el campo solo admite dígitos y como mucho esta cantidad: lo demás que se escriba o se pegue
   * se descarta al momento (p. ej. un código numérico).
   */
  soloDigitos?: number
}

export function CampoTexto<T extends FieldValues>({
  control,
  nombre,
  etiqueta,
  descripcion,
  type = 'text',
  autoComplete,
  inputMode,
  requerido = true,
  soloDigitos,
}: CampoTextoProps<T>) {
  return (
    <FormField
      control={control}
      name={nombre}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{etiqueta}</FormLabel>
          <FormControl>
            <Input
              type={type}
              autoComplete={autoComplete}
              inputMode={inputMode}
              aria-required={requerido}
              name={field.name}
              ref={field.ref}
              onBlur={field.onBlur}
              // Sin `maxLength`: el navegador cortaría lo pegado ANTES de quitar espacios y signos
              // («12 34-56 78» quedaría en «12 34-»). El tope lo pone `soloLosDigitos`.
              onChange={(e) => {
                field.onChange(soloDigitos === undefined ? e : soloLosDigitos(e.target.value, soloDigitos))
              }}
              value={typeof field.value === 'string' ? field.value : ''}
              disabled={field.disabled}
              // Sin corrector ortográfico en claves ni en correos.
              spellCheck={type === 'password' || type === 'email' ? false : undefined}
            />
          </FormControl>
          {descripcion !== undefined && <FormDescription>{descripcion}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  )
}

export interface OpcionSelect {
  valor: string
  etiqueta: string
}

/** Estado de carga de un catálogo (roles, categorías…) que alimenta un selector. */
export interface CargaCatalogo {
  cargando: boolean
  fallo: boolean
  reintentar: () => void
}

interface CampoSelectProps<T extends FieldValues> {
  control: Control<T>
  nombre: FieldPath<T>
  etiqueta: string
  opciones: readonly OpcionSelect[]
  placeholder: string
  descripcion?: string
  requerido?: boolean
  /** Cómo va la carga del catálogo; el selector se deshabilita mientras no esté listo. */
  carga?: CargaCatalogo
  /** Nombre del catálogo para el aviso de error: «los roles», «las categorías». */
  catalogo?: string
}

export function CampoSelect<T extends FieldValues>({
  control,
  nombre,
  etiqueta,
  opciones,
  placeholder,
  descripcion,
  requerido = true,
  carga,
  catalogo = 'las opciones',
}: CampoSelectProps<T>) {
  return (
    <FormField
      control={control}
      name={nombre}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{etiqueta}</FormLabel>
          <Select
            name={field.name}
            value={typeof field.value === 'string' ? field.value : ''}
            onValueChange={field.onChange}
            disabled={field.disabled === true || carga?.cargando === true}
          >
            <FormControl>
              <SelectTrigger
                ref={field.ref}
                onBlur={field.onBlur}
                aria-required={requerido}
                className="w-full"
              >
                <SelectValue placeholder={carga?.cargando === true ? 'Cargando…' : placeholder} />
              </SelectTrigger>
            </FormControl>
            <SelectContent>
              {opciones.map((opcion) => (
                <SelectItem key={opcion.valor} value={opcion.valor}>
                  {opcion.etiqueta}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {descripcion !== undefined && <FormDescription>{descripcion}</FormDescription>}
          {carga?.fallo === true && (
            <p role="alert" className="flex flex-wrap items-center gap-x-2 text-sm text-destructive">
              No se pudieron cargar {catalogo}.
              <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={carga.reintentar}>
                Reintentar
              </Button>
            </p>
          )}
          <FormMessage />
        </FormItem>
      )}
    />
  )
}
