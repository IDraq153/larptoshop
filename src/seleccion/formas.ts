// Rasteriza rectángulos, elipses y polígonos a máscaras con bordes suavizados.
import { crearSeleccion, type Seleccion } from './mascara.ts'
import type { Punto, Rect } from '../nucleo/tipos.ts'

const SUBFILAS = 4

export function seleccionRect(ancho: number, alto: number, r: Rect): Seleccion | null {
  const x0 = Math.max(0, Math.round(r.x)), x1 = Math.min(ancho, Math.round(r.x + r.ancho))
  const y0 = Math.max(0, Math.round(r.y)), y1 = Math.min(alto, Math.round(r.y + r.alto))
  const datos = new Uint8Array(ancho * alto)
  if (x1 > x0) for (let y = y0; y < y1; y++) datos.fill(255, y * ancho + x0, y * ancho + x1)
  return crearSeleccion(ancho, alto, datos)
}

/**
 * Recorre cada fila en varias subfilas; `tramos` devuelve los pares [desde, hasta]
 * interiores a la altura dada y la cobertura horizontal se calcula exacta.
 */
function rasterizar(ancho: number, alto: number, yMin: number, yMax: number, tramos: (y: number) => number[]): Seleccion | null {
  const datos = new Uint8Array(ancho * alto)
  const fila = new Float32Array(ancho)
  for (let y = Math.max(0, Math.floor(yMin)); y < Math.min(alto, Math.ceil(yMax)); y++) {
    let min = ancho, max = 0
    for (let s = 0; s < SUBFILAS; s++) {
      const t = tramos(y + (s + 0.5) / SUBFILAS)
      for (let k = 0; k + 1 < t.length; k += 2) {
        const a = Math.max(0, t[k]), b = Math.min(ancho, t[k + 1])
        if (b <= a) continue
        const ia = Math.floor(a), ib = Math.ceil(b) - 1
        if (ia === ib) fila[ia] += b - a
        else {
          fila[ia] += ia + 1 - a
          for (let x = ia + 1; x < ib; x++) fila[x] += 1
          fila[ib] += b - ib
        }
        if (ia < min) min = ia
        if (ib + 1 > max) max = ib + 1
      }
    }
    for (let x = min; x < max; x++) {
      datos[y * ancho + x] = Math.min(255, Math.round((fila[x] / SUBFILAS) * 255))
      fila[x] = 0
    }
  }
  return crearSeleccion(ancho, alto, datos)
}

export function seleccionElipse(ancho: number, alto: number, r: Rect): Seleccion | null {
  const rx = r.ancho / 2, ry = r.alto / 2
  if (rx <= 0 || ry <= 0) return null
  const cx = r.x + rx, cy = r.y + ry
  return rasterizar(ancho, alto, r.y, r.y + r.alto, (y) => {
    const t = (y - cy) / ry
    if (t <= -1 || t >= 1) return []
    const dx = rx * Math.sqrt(1 - t * t)
    return [cx - dx, cx + dx]
  })
}

/** Polígono cerrado (lazo) con regla par-impar. */
export function seleccionPoligono(ancho: number, alto: number, puntos: readonly Punto[]): Seleccion | null {
  if (puntos.length < 3) return null
  let yMin = Infinity, yMax = -Infinity
  for (const p of puntos) {
    yMin = Math.min(yMin, p.y)
    yMax = Math.max(yMax, p.y)
  }
  return rasterizar(ancho, alto, yMin, yMax, (y) => {
    const cortes: number[] = []
    for (let i = 0; i < puntos.length; i++) {
      const a = puntos[i], b = puntos[(i + 1) % puntos.length]
      if ((a.y <= y) === (b.y <= y)) continue
      cortes.push(a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x))
    }
    return cortes.sort((m, n) => m - n)
  })
}
