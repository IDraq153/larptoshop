import type { Punto, Rect } from '../nucleo/tipos.ts'

/** Rectángulo entre dos puntos; con proporcional, lados iguales. */
export function rectDeArrastre(inicio: Punto, fin: Punto, proporcional: boolean): Rect {
  let dx = fin.x - inicio.x
  let dy = fin.y - inicio.y
  if (proporcional) {
    const lado = Math.max(Math.abs(dx), Math.abs(dy))
    dx = Math.sign(dx || 1) * lado
    dy = Math.sign(dy || 1) * lado
  }
  return {
    x: Math.round(Math.min(inicio.x, inicio.x + dx)),
    y: Math.round(Math.min(inicio.y, inicio.y + dy)),
    ancho: Math.round(Math.abs(dx)),
    alto: Math.round(Math.abs(dy)),
  }
}
