// Marco de recorte: tiradores y ajuste. Funciones puras.
import type { Punto, Rect } from '../nucleo/tipos.ts'

/** Combinación de lados que mueve un tirador ('n', 'so'...), o 'mover'. */
export type Tirador = 'n' | 's' | 'e' | 'o' | 'ne' | 'no' | 'se' | 'so' | 'mover'

export const TIRADORES: Exclude<Tirador, 'mover'>[] = ['no', 'n', 'ne', 'e', 'se', 's', 'so', 'o']

export function puntoDeTirador(r: Rect, t: Exclude<Tirador, 'mover'>): Punto {
  return {
    x: t.includes('o') ? r.x : t.includes('e') ? r.x + r.ancho : r.x + r.ancho / 2,
    y: t.includes('n') ? r.y : t.includes('s') ? r.y + r.alto : r.y + r.alto / 2,
  }
}

export function tiradorEn(r: Rect, p: Punto, tolerancia: number): Tirador | null {
  let mejor: Tirador | null = null
  let distancia = tolerancia
  for (const t of TIRADORES) {
    const q = puntoDeTirador(r, t)
    const d = Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y))
    if (d <= distancia) {
      mejor = t
      distancia = d
    }
  }
  if (mejor) return mejor
  return p.x > r.x && p.y > r.y && p.x < r.x + r.ancho && p.y < r.y + r.alto ? 'mover' : null
}

const entre = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

/** Arrastra un tirador sin salirse del documento ni bajar de 1 px. */
export function ajustarMarco(r: Rect, t: Tirador, dx: number, dy: number, ancho: number, alto: number): Rect {
  dx = Math.round(dx)
  dy = Math.round(dy)
  if (t === 'mover') return { ...r, x: entre(r.x + dx, 0, ancho - r.ancho), y: entre(r.y + dy, 0, alto - r.alto) }
  let x0 = r.x, y0 = r.y, x1 = r.x + r.ancho, y1 = r.y + r.alto
  if (t.includes('o')) x0 = entre(x0 + dx, 0, x1 - 1)
  if (t.includes('e')) x1 = entre(x1 + dx, x0 + 1, ancho)
  if (t.includes('n')) y0 = entre(y0 + dy, 0, y1 - 1)
  if (t.includes('s')) y1 = entre(y1 + dy, y0 + 1, alto)
  return { x: x0, y: y0, ancho: x1 - x0, alto: y1 - y0 }
}

/** Parte de un rectángulo que cae dentro del documento (null si no hay). */
export function limitarAlDocumento(r: Rect, ancho: number, alto: number): Rect | null {
  const x = entre(Math.round(r.x), 0, ancho), y = entre(Math.round(r.y), 0, alto)
  const x1 = entre(Math.round(r.x + r.ancho), 0, ancho), y1 = entre(Math.round(r.y + r.alto), 0, alto)
  return x1 > x && y1 > y ? { x, y, ancho: x1 - x, alto: y1 - y } : null
}
