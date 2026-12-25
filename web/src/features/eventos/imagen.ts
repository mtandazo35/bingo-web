/** Lado máximo: nítida incluso a todo el ancho de la hoja y muy por debajo del límite de la API. */
const LADO = 1200

/** Reduce la imagen y la devuelve en base64 (sin el prefijo `data:`): JPEG o, si tiene transparencia, PNG. */
export async function reducirImagen(archivo: File): Promise<string> {
  const mapa = await createImageBitmap(archivo)
  const escala = Math.min(1, LADO / Math.max(mapa.width, mapa.height))
  const lienzo = document.createElement('canvas')
  lienzo.width = Math.max(1, Math.round(mapa.width * escala))
  lienzo.height = Math.max(1, Math.round(mapa.height * escala))
  const ctx = lienzo.getContext('2d')
  if (ctx === null) throw new Error('sin lienzo')
  ctx.drawImage(mapa, 0, 0, lienzo.width, lienzo.height)
  mapa.close()
  const { data } = ctx.getImageData(0, 0, lienzo.width, lienzo.height)
  let transparente = false
  for (let i = 3; i < data.length && !transparente; i += 4) transparente = data[i] < 255
  return (transparente ? lienzo.toDataURL('image/png') : lienzo.toDataURL('image/jpeg', 0.9)).split(',')[1]
}
