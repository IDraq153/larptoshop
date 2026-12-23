// Edición de los puntos de una curva. Funciones puras.
import type { PuntoCurva } from './interpolacion.ts'

const entre = (v: number, min: number, max: number) => Math.round(Math.min(max, Math.max(min, v)))

/** Mueve un punto sin que cruce a sus vecinos. */
export function moverPunto(puntos: readonly PuntoCurva[], i: number, x: number, y: number): PuntoCurva[] {
  const min = i > 0 ? puntos[i - 1][0] + 1 : 0
  const max = i < puntos.length - 1 ? puntos[i + 1][0] - 1 : 255
  return puntos.map((p, k) => (k === i ? [entre(x, min, max), entre(y, 0, 255)] : p))
}

/** Inserta un punto en su sitio; devuelve también su posición. */
export function anadirPunto(puntos: readonly PuntoCurva[], x: number, y: number): { puntos: PuntoCurva[]; indice: number } {
  x = entre(x, 0, 255)
  const existente = puntos.findIndex((p) => Math.abs(p[0] - x) < 4)
  if (existente >= 0) return { puntos: [...puntos], indice: existente }
  const nuevos: PuntoCurva[] = [...puntos, [x, entre(y, 0, 255)] as const].sort((a, b) => a[0] - b[0])
  return { puntos: nuevos, indice: nuevos.findIndex((p) => p[0] === x) }
}

/** Los dos extremos se conservan siempre. */
export function quitarPunto(puntos: readonly PuntoCurva[], i: number): PuntoCurva[] {
  return i <= 0 || i >= puntos.length - 1 ? [...puntos] : puntos.filter((_, k) => k !== i)
}

/** Entrada a la mitad del hueco más ancho entre puntos. */
export function huecoMayor(puntos: readonly PuntoCurva[]): number {
  let mejor = 128, ancho = 0
  for (let i = 0; i + 1 < puntos.length; i++) {
    const d = puntos[i + 1][0] - puntos[i][0]
    if (d > ancho) {
      ancho = d
      mejor = Math.round(puntos[i][0] + d / 2)
    }
  }
  return mejor
}
