import type { Rect, Vista, Punto } from './tipos.ts'

export function unirRect(a: Rect, b: Rect): Rect {
  const x = Math.min(a.x, b.x)
  const y = Math.min(a.y, b.y)
  return {
    x, y,
    ancho: Math.max(a.x + a.ancho, b.x + b.ancho) - x,
    alto: Math.max(a.y + a.alto, b.y + b.alto) - y,
  }
}

export const ESCALA_MIN = 0.02
export const ESCALA_MAX = 64

/** Cambia el zoom dejando fijo el punto de pantalla indicado. */
export function zoomEnPunto(vista: Vista, escala: number, centro: Punto): Vista {
  const nueva = Math.min(ESCALA_MAX, Math.max(ESCALA_MIN, escala))
  const f = nueva / vista.escala
  return { ...vista, escala: nueva, x: centro.x - (centro.x - vista.x) * f, y: centro.y - (centro.y - vista.y) * f }
}

/** Vista tras cambiar el tamaño del área: lo que estaba centrado sigue centrado. */
export function mantenerCentro(
  vista: Vista, antes: { ancho: number; alto: number }, despues: { ancho: number; alto: number },
): Vista {
  return { ...vista, x: vista.x + (despues.ancho - antes.ancho) / 2, y: vista.y + (despues.alto - antes.alto) / 2 }
}
