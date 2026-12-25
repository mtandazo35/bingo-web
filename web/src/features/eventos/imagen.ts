/** Lado máximo del logo: suficiente para imprimirlo nítido y muy por debajo del límite de la API. */
const LADO = 600

/** Reduce la imagen y la devuelve como JPEG en base64 (sin el prefijo `data:`), sobre fondo blanco. */
export async function reducirImagen(archivo: File): Promise<string> {
  const mapa = await createImageBitmap(archivo)
  const escala = Math.min(1, LADO / Math.max(mapa.width, mapa.height))
  const lienzo = document.createElement('canvas')
  lienzo.width = Math.max(1, Math.round(mapa.width * escala))
  lienzo.height = Math.max(1, Math.round(mapa.height * escala))
  const ctx = lienzo.getContext('2d')
  if (ctx === null) throw new Error('sin lienzo')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, lienzo.width, lienzo.height)
  ctx.drawImage(mapa, 0, 0, lienzo.width, lienzo.height)
  mapa.close()
  return lienzo.toDataURL('image/jpeg', 0.92).split(',')[1]
}
