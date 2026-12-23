// Máscaras de capa. El valor de gris de cada píxel se guarda en el canal alfa de un
// lienzo blanco (255 = se ve, 0 = oculto), con su propia posición en el documento.
// Fuera del lienzo de la máscara vale `fondo`. Como las capas, son inmutables.
import { contexto, crearLienzo, PIXELES_MAXIMOS } from '../nucleo/lienzo.ts'
import { unirRect } from '../nucleo/geometria.ts'
import { lienzoDeSeleccion } from '../seleccion/lienzo.ts'
import type { Capa, Documento, Mascara, Rect } from '../nucleo/tipos.ts'

export type TipoMascara = 'todo' | 'nada' | 'seleccion'

/** Gris (0–255) con el que un color pinta en una máscara. */
export function grisDeColor(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  return Math.round(0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255))
}

/** Convierte en el sitio píxeles de máscara (valor en alfa) a gris opaco. */
export function alfaAGris(datos: Uint8ClampedArray): Uint8ClampedArray {
  for (let p = 0; p < datos.length; p += 4) {
    const v = datos[p + 3]
    datos[p] = datos[p + 1] = datos[p + 2] = v
    datos[p + 3] = 255
  }
  return datos
}

/** Inversa de la anterior: la luminancia (por la opacidad) pasa al canal alfa. */
export function grisAAlfa(datos: Uint8ClampedArray): Uint8ClampedArray {
  for (let p = 0; p < datos.length; p += 4) {
    const v = ((0.299 * datos[p] + 0.587 * datos[p + 1] + 0.114 * datos[p + 2]) * datos[p + 3]) / 255
    datos[p] = datos[p + 1] = datos[p + 2] = 255
    datos[p + 3] = Math.round(v)
  }
  return datos
}

export const rectDeMascara = (m: Mascara): Rect => ({ x: m.x, y: m.y, ancho: m.lienzo.width, alto: m.lienzo.height })

/** Zona que cubre una máscara nueva: el documento y la capa entera. */
export function zonaDeMascaraNueva(doc: Documento, capa: Capa): Rect {
  return unirRect(
    { x: capa.x, y: capa.y, ancho: capa.lienzo.width, alto: capa.lienzo.height },
    { x: 0, y: 0, ancho: doc.ancho, alto: doc.alto },
  )
}

export function crearMascara(doc: Documento, capa: Capa, tipo: TipoMascara): Mascara | null {
  if (tipo === 'seleccion' && !doc.seleccion) return null
  const r = zonaDeMascaraNueva(doc, capa)
  if (r.ancho * r.alto > PIXELES_MAXIMOS * 2) return null
  const lienzo = crearLienzo(r.ancho, r.alto)
  const g = contexto(lienzo)
  if (tipo === 'todo') {
    g.fillStyle = '#ffffff'
    g.fillRect(0, 0, r.ancho, r.alto)
  } else if (tipo === 'seleccion') {
    g.drawImage(lienzoDeSeleccion(doc.seleccion!), -r.x, -r.y)
    colorearBlanco(g)
  }
  return { lienzo, x: r.x, y: r.y, activa: true, fondo: tipo === 'todo' ? 255 : 0 }
}

/** Deja el lienzo blanco conservando el alfa. */
export function colorearBlanco(g: CanvasRenderingContext2D): void {
  g.save()
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalCompositeOperation = 'source-in'
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, g.canvas.width, g.canvas.height)
  g.restore()
}

export function invertirMascara(m: Mascara): Mascara {
  const lienzo = crearLienzo(m.lienzo.width, m.lienzo.height)
  const g = contexto(lienzo)
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, lienzo.width, lienzo.height)
  g.globalCompositeOperation = 'destination-out'
  g.drawImage(m.lienzo, 0, 0)
  return { ...m, lienzo, fondo: m.fondo ? 0 : 255 }
}

/** Copia de la máscara ampliada para cubrir también todo el documento. */
export function mascaraEditable(m: Mascara, doc: Documento): { lienzo: HTMLCanvasElement; x: number; y: number } | null {
  const r = unirRect(rectDeMascara(m), { x: 0, y: 0, ancho: doc.ancho, alto: doc.alto })
  if (r.ancho * r.alto > PIXELES_MAXIMOS * 2) return null
  const lienzo = crearLienzo(r.ancho, r.alto)
  const g = contexto(lienzo)
  if (m.fondo) {
    g.fillStyle = '#ffffff'
    g.fillRect(0, 0, r.ancho, r.alto)
    g.clearRect(m.x - r.x, m.y - r.y, m.lienzo.width, m.lienzo.height)
  }
  g.drawImage(m.lienzo, m.x - r.x, m.y - r.y)
  return { lienzo, x: r.x, y: r.y }
}
