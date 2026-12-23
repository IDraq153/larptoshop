import { contexto, crearLienzo } from '../nucleo/lienzo.ts'
import type { Seleccion } from './mascara.ts'

const cache = new WeakMap<Seleccion, HTMLCanvasElement>()

/** La máscara como canal alfa de un lienzo, para recortar con composición. */
export function lienzoDeSeleccion(s: Seleccion): HTMLCanvasElement {
  let lienzo = cache.get(s)
  if (lienzo) return lienzo
  lienzo = crearLienzo(s.ancho, s.alto)
  const g = contexto(lienzo)
  const imagen = g.createImageData(s.ancho, s.alto)
  for (let i = 0; i < s.datos.length; i++) imagen.data[i * 4 + 3] = s.datos[i]
  g.putImageData(imagen, 0, 0)
  cache.set(s, lienzo)
  return lienzo
}
