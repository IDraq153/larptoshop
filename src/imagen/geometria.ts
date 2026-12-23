// Geometría pura de rotar, voltear, recortar y redimensionar (también de máscaras).
import { crearSeleccion, type Seleccion } from '../seleccion/mascara.ts'
import type { Rect } from '../nucleo/tipos.ts'

/** Matriz de canvas: x' = a·x + c·y + e, y' = b·x + d·y + f. */
export type Matriz = readonly [a: number, b: number, c: number, d: number, e: number, f: number]

export interface Transformacion { matriz: Matriz; ancho: number; alto: number }

export type OpExacta = 'derecha' | 'izquierda' | 'media' | 'horizontal' | 'vertical'

/** Transformaciones exactas a nivel de píxel de un lienzo de ancho × alto. */
export function transformacionExacta(op: OpExacta, ancho: number, alto: number): Transformacion {
  switch (op) {
    case 'derecha': return { matriz: [0, 1, -1, 0, alto, 0], ancho: alto, alto: ancho }
    case 'izquierda': return { matriz: [0, -1, 1, 0, 0, ancho], ancho: alto, alto: ancho }
    case 'media': return { matriz: [-1, 0, 0, -1, ancho, alto], ancho, alto }
    case 'horizontal': return { matriz: [-1, 0, 0, 1, ancho, 0], ancho, alto }
    case 'vertical': return { matriz: [1, 0, 0, -1, 0, alto], ancho, alto }
  }
}

/** Rectángulo envolvente de un rectángulo transformado, en píxeles enteros. */
export function mapearRect([a, b, c, d, e, f]: Matriz, r: Rect): Rect {
  const xs: number[] = [], ys: number[] = []
  for (const [x, y] of [[r.x, r.y], [r.x + r.ancho, r.y], [r.x, r.y + r.alto], [r.x + r.ancho, r.y + r.alto]]) {
    xs.push(a * x + c * y + e)
    ys.push(b * x + d * y + f)
  }
  // El margen evita que los errores de coma flotante añadan un píxel.
  const x = Math.floor(Math.min(...xs) + 1e-6), y = Math.floor(Math.min(...ys) + 1e-6)
  return { x, y, ancho: Math.ceil(Math.max(...xs) - 1e-6) - x, alto: Math.ceil(Math.max(...ys) - 1e-6) - y }
}

/** Giro en sentido horario alrededor del centro; el lienzo crece para que quepa. */
export function rotacionLibre(grados: number, ancho: number, alto: number): Transformacion {
  const rad = (grados * Math.PI) / 180
  const cos = Math.cos(rad), sin = Math.sin(rad)
  const nw = Math.ceil(Math.abs(ancho * cos) + Math.abs(alto * sin) - 1e-6)
  const nh = Math.ceil(Math.abs(ancho * sin) + Math.abs(alto * cos) - 1e-6)
  const e = nw / 2 - (cos * ancho - sin * alto) / 2
  const f = nh / 2 - (sin * ancho + cos * alto) / 2
  return { matriz: [cos, sin, -sin, cos, e, f], ancho: nw, alto: nh }
}

/** Devuelve la operación exacta equivalente a un ángulo múltiplo de 90°, si la hay. */
export function opDeAngulo(grados: number): OpExacta | 'nada' | null {
  const g = ((grados % 360) + 360) % 360
  return g === 0 ? 'nada' : g === 90 ? 'derecha' : g === 180 ? 'media' : g === 270 ? 'izquierda' : null
}

/** Transforma la máscara muestreando el origen de cada píxel de destino. */
export function transformarMascara(s: Seleccion, t: Transformacion, suave = false): Seleccion | null {
  const [a, b, c, d, e, f] = t.matriz
  const det = a * d - b * c
  const datos = new Uint8Array(t.ancho * t.alto)
  const leer = (x: number, y: number) => (x < 0 || y < 0 || x >= s.ancho || y >= s.alto ? 0 : s.datos[y * s.ancho + x])
  for (let y = 0; y < t.alto; y++) {
    for (let x = 0; x < t.ancho; x++) {
      const px = x + 0.5 - e, py = y + 0.5 - f
      const ox = (d * px - c * py) / det, oy = (a * py - b * px) / det
      if (!suave) {
        datos[y * t.ancho + x] = leer(Math.floor(ox), Math.floor(oy))
        continue
      }
      const ix = Math.floor(ox - 0.5), iy = Math.floor(oy - 0.5)
      const fx = ox - 0.5 - ix, fy = oy - 0.5 - iy
      datos[y * t.ancho + x] = Math.round(
        (leer(ix, iy) * (1 - fx) + leer(ix + 1, iy) * fx) * (1 - fy) +
        (leer(ix, iy + 1) * (1 - fx) + leer(ix + 1, iy + 1) * fx) * fy,
      )
    }
  }
  return crearSeleccion(t.ancho, t.alto, datos)
}

export function recortarMascara(s: Seleccion, r: Rect): Seleccion | null {
  return transformarMascara(s, { matriz: [1, 0, 0, 1, -r.x, -r.y], ancho: r.ancho, alto: r.alto })
}

export function escalarMascara(s: Seleccion, ancho: number, alto: number, suave: boolean): Seleccion | null {
  return transformarMascara(s, { matriz: [ancho / s.ancho, 0, 0, alto / s.alto, 0, 0], ancho, alto }, suave)
}

/** Posición y tamaño de una capa al escalar; las capas contiguas siguen contiguas. */
export function escalarRect(r: Rect, sx: number, sy: number): Rect {
  const x = Math.round(r.x * sx), y = Math.round(r.y * sy)
  return {
    x, y,
    ancho: Math.max(1, Math.round((r.x + r.ancho) * sx) - x),
    alto: Math.max(1, Math.round((r.y + r.alto) * sy) - y),
  }
}

/** Esquina de una capa al girarla 90° sobre su centro (ida y vuelta sin deriva). */
export function giroDeCapa(r: Rect): Rect {
  const d = Math.trunc((r.ancho - r.alto) / 2)
  return { x: r.x + d, y: r.y - d, ancho: r.alto, alto: r.ancho }
}
