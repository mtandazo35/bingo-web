/**
 * Formulario de inicio de sesión (react-hook-form + zod + componentes de shadcn/ui).
 *
 * Errores del servidor (`docs/modulos/usuarios.md` sección 4), siempre un solo mensaje:
 *  - 401 `credenciales_invalidas` → el `mensaje` del servidor, tal cual, en un aviso (no se distingue correo
 *    inexistente, clave mala ni usuario inactivo). El foco vuelve a la clave.
 *  - 429 `demasiados_intentos`    → mensaje de espera, cuenta atrás visible (con tope de 1 h) y botón bloqueado
 *    hasta que pase. El foco va al aviso (el botón está deshabilitado).
 *  - 503 `servidor_ocupado`       → aviso propio («atendiendo muchas solicitudes»); el botón sigue habilitado.
 *  - 422 `validacion`             → `campos` pasan a los campos del formulario.
 *  - 5xx                          → texto fijo en español: el `mensaje` del servidor puede traer detalles técnicos
 *    y no se pinta nunca.
 *  - 400, `sin_conexion`…         → `mensajeDeError(e)`.
 *
 * La clave NUNCA se conserva tras enviar: se vacía con cualquier resultado que no sea entrar (con éxito el
 * formulario desaparece). Todo error sin campo al que volver (429, 503, 5xx, red, 422 sin campos conocidos) lleva
 * el foco al aviso, para que no se pierda en `<body>`.
 */
import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Form } from '@/components/ui/form'
import { ApiError, mensajeDeError } from '@/lib/api'
import { useTituloDeDocumento } from '@/lib/useTituloDeDocumento'
import { AvisoErrorLogin } from './AvisoErrorLogin'
import { CampoClave } from './CampoClave'
import { CampoCorreo } from './CampoCorreo'
import { useAuth } from './contract'
import { CuentaAtrasBloqueo } from './CuentaAtrasBloqueo'
import { formatearEspera, segundosDeEspera } from './espera'
import { CAMPOS_LOGIN, esquemaLogin, type ValoresLogin } from './esquemas'
import { LoginLayout } from './LoginLayout'
import { useCuentaAtras } from './useCuentaAtras'

const MENSAJE_SERVIDOR = 'El servidor tuvo un problema. Inténtalo de nuevo más tarde.'
const MENSAJE_SERVIDOR_OCUPADO =
  'El servidor está atendiendo muchas solicitudes. Espera unos segundos e inténtalo de nuevo.'

interface AvisoError {
  mensaje: string
  /** `true` si el foco debe ir al aviso (no hay un campo al que volver). */
  enfocar: boolean
}

export function FormularioLogin() {
  useTituloDeDocumento('Iniciar sesión')
  const { login } = useAuth()
  const [aviso, setAviso] = useState<AvisoError | null>(null)
  const [avisoListo, setAvisoListo] = useState(false)
  // Segunda barrera contra el doble envío (la primera es el botón deshabilitado).
  const enviando = useRef(false)

  const formulario = useForm<ValoresLogin>({
    resolver: zodResolver(esquemaLogin),
    defaultValues: { correo: '', clave: '' },
  })
  const { setError, setFocus, resetField } = formulario
  const { isSubmitting } = formulario.formState

  const {
    restante,
    total,
    iniciar: iniciarCuentaAtras,
  } = useCuentaAtras(() => {
    // Terminada la espera, el aviso de bloqueo ya no es cierto: se retira y se avisa (de forma educada, sin
    // interrumpir) a quien usa un lector de pantalla.
    setAviso(null)
    setAvisoListo(true)
  })
  const bloqueado = restante > 0

  /** Devuelve `true` si algún campo del 422 pertenece a este formulario. */
  function mostrarErroresDeCampos(campos: Record<string, string> | undefined): boolean {
    let esElPrimero = true
    for (const nombre of CAMPOS_LOGIN) {
      const mensaje = campos?.[nombre]
      if (mensaje === undefined || mensaje === '') continue
      setError(nombre, { type: 'server', message: mensaje }, { shouldFocus: esElPrimero })
      esElPrimero = false
    }
    return !esElPrimero
  }

  function gestionarError(error: unknown) {
    // Tras enviar, la clave no se queda en el formulario (ni en el DOM) pase lo que pase.
    resetField('clave')
    if (error instanceof ApiError) {
      if (error.status === 401 && error.codigo === 'credenciales_invalidas') {
        setAviso({ mensaje: error.mensaje, enfocar: false })
        setFocus('clave')
        return
      }
      if (error.status === 429 && error.codigo === 'demasiados_intentos') {
        const segundos = segundosDeEspera(error.extra)
        if (segundos === null) {
          // El servidor no dijo cuánto: se muestra su mensaje y no se inventa una espera.
          setAviso({ mensaje: error.mensaje, enfocar: true })
          return
        }
        setAviso({
          mensaje: `Demasiados intentos fallidos. Vuelve a intentarlo en ${formatearEspera(segundos)}.`,
          enfocar: true,
        })
        iniciarCuentaAtras(segundos)
        return
      }
      if (error.status === 422 && error.codigo === 'validacion') {
        if (mostrarErroresDeCampos(error.campos)) return
      }
      if (error.status === 503 && error.codigo === 'servidor_ocupado') {
        // Texto propio (no el del servidor).
        setAviso({ mensaje: MENSAJE_SERVIDOR_OCUPADO, enfocar: true })
        return
      }
      if (error.status >= 500) {
        setAviso({ mensaje: MENSAJE_SERVIDOR, enfocar: true })
        return
      }
    }
    setAviso({ mensaje: mensajeDeError(error), enfocar: true })
  }

  async function alEnviar(valores: ValoresLogin) {
    if (enviando.current || bloqueado) return
    enviando.current = true
    setAviso(null)
    setAvisoListo(false)
    try {
      // Si sale bien, `AuthProvider` pasa a `autenticado` y `LoginPage` redirige sola.
      await login(valores.correo, valores.clave)
    } catch (error) {
      gestionarError(error)
    } finally {
      enviando.current = false
    }
  }

  return (
    <LoginLayout>
      <Card className="shadow-lg [--card-spacing:--spacing(6)]">
        <CardHeader>
          <CardTitle className="text-2xl font-semibold tracking-tight">
            <h1>Iniciar sesión</h1>
          </CardTitle>
          <CardDescription>Accede con tu correo y tu contraseña.</CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...formulario}>
            <form
              onSubmit={(evento) => void formulario.handleSubmit(alEnviar)(evento)}
              // Sin validación nativa: el navegador rechazaría correos heredados que el servidor sí acepta y
              // bloquearía el envío antes de que lo decida el servidor. Los avisos son los nuestros, accesibles.
              noValidate
              aria-busy={isSubmitting}
              className="grid gap-5"
            >
              {aviso !== null && <AvisoErrorLogin mensaje={aviso.mensaje} enfocar={aviso.enfocar} />}
              {bloqueado && <CuentaAtrasBloqueo restante={restante} total={total} />}

              <CampoCorreo control={formulario.control} />
              <CampoClave control={formulario.control} />

              {/* `disabled:opacity-90` (el botón trae 50 %): «Entrando…» es el único indicador de progreso y al
                  50 % su contraste era insuficiente. Al 90 % se mantiene (tokens `primary`/`primary-foreground`). */}
              <Button
                type="submit"
                size="lg"
                className="h-11 w-full text-base disabled:opacity-90"
                disabled={isSubmitting || bloqueado}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
                    Entrando…
                  </>
                ) : (
                  'Entrar'
                )}
              </Button>

              <p role="status" className="sr-only">
                {avisoListo ? 'Ya puedes intentarlo de nuevo.' : ''}
              </p>
            </form>
          </Form>
        </CardContent>
      </Card>
    </LoginLayout>
  )
}
