// Base de los efectos que calculan sus píxeles en memoria sello a sello.
import { alfaAGris, grisAAlfa } from '../capas/mascara.ts'
import { contexto } from '../nucleo/lienzo.ts'
import type { Rect } from '../nucleo/tipos.ts'
import type { Lamina } from '../retoque/arrastre.ts'
import type { Trazo } from './trazo.ts'

export interface Memoria {
  /** Los píxeles al empezar; no se modifican. En una máscara, en grises. */
  original: Uint8ClampedArray
  lamina: Lamina
  /** Lleva la zona `r` de la memoria al lienzo (con su clip ya puesto). */
  volcar(g: CanvasRenderingContext2D, r: Rect): void
}

export function memoriaDe(t: Trazo): Memoria {
  const { width, height } = t.original
  const imagen = contexto(t.original, true).getImageData(0, 0, width, height)
  if (t.enMascara) alfaAGris(imagen.data)
  const original = new Uint8ClampedArray(imagen.data)
  return {
    original,
    lamina: { datos: imagen.data, ancho: width, alto: height, seleccion: t.seleccion() },
    volcar(g, r) {
      const x = Math.max(0, r.x), y = Math.max(0, r.y)
      const ancho = Math.min(width, r.x + r.ancho) - x, alto = Math.min(height, r.y + r.alto) - y
      if (ancho <= 0 || alto <= 0) return
      if (!t.enMascara) return g.putImageData(imagen, 0, 0, x, y, ancho, alto)
      const trozo = new ImageData(ancho, alto)
      for (let f = 0; f < alto; f++) {
        const desde = ((y + f) * width + x) * 4
        trozo.data.set(imagen.data.subarray(desde, desde + ancho * 4), f * ancho * 4)
      }
      grisAAlfa(trozo.data)
      g.putImageData(trozo, x, y)
    },
  }
}
