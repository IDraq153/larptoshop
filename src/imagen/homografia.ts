// Deformación proyectiva: homografía entre cuadriláteros y remuestreo por píxel.
// Cada píxel de destino se calcula con la misma fórmula, así que no hay costuras.
import type { Punto } from '../nucleo/tipos.ts'

/** [a b c; d e f; g h 1] en una lista de nueve. */
export type Homografia = readonly number[]
/** Esquinas en orden: arriba-izquierda, arriba-derecha, abajo-derecha, abajo-izquierda. */
export type Cuad = readonly [Punto, Punto, Punto, Punto]

/** Homografía que lleva cada punto de `de` al de `a`; null si es degenerada. */
export function homografia(de: Cuad, a: Cuad): Homografia | null {
  const m: number[][] = []
  for (let i = 0; i < 4; i++) {
    const { x, y } = de[i], { x: u, y: v } = a[i]
    m.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v])
  }
  for (let c = 0; c < 8; c++) {
    let p = c
    for (let f = c + 1; f < 8; f++) if (Math.abs(m[f][c]) > Math.abs(m[p][c])) p = f
    if (Math.abs(m[p][c]) < 1e-9) return null
    ;[m[c], m[p]] = [m[p], m[c]]
    for (let f = 0; f < 8; f++) {
      if (f === c) continue
      const k = m[f][c] / m[c][c]
      for (let j = c; j < 9; j++) m[f][j] -= k * m[c][j]
    }
  }
  return [...m.map((f, i) => f[8] / f[i]), 1]
}

export function aplicarH(h: Homografia, p: Punto): Punto {
  const w = h[6] * p.x + h[7] * p.y + h[8]
  return { x: (h[0] * p.x + h[1] * p.y + h[2]) / w, y: (h[3] * p.x + h[4] * p.y + h[5]) / w }
}

export function invertirH(h: Homografia): Homografia {
  const [a, b, c, d, e, f, g, i, j] = h
  const adj = [e * j - f * i, c * i - b * j, b * f - c * e, f * g - d * j, a * j - c * g, c * d - a * f, d * i - e * g, b * g - a * i, a * e - b * d]
  const det = a * adj[0] + b * adj[3] + c * adj[6]
  return adj.map((v) => v / det)
}

/** Verdadero si el cuadrilátero es convexo (también reflejado): sin horizonte por medio. */
export function esConvexo(q: Cuad): boolean {
  let signo = 0
  for (let i = 0; i < 4; i++) {
    const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4]
    const z = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)
    if (Math.abs(z) < 1e-6) return false
    if (signo && Math.sign(z) !== signo) return false
    signo = Math.sign(z)
  }
  return true
}

export interface Fuente { data: Uint8ClampedArray; width: number; height: number }

/** Mitad de tamaño promediando con el alfa (para reducir sin dientes). */
export function reducirMitad(f: Fuente): Fuente {
  const width = Math.max(1, f.width >> 1), height = Math.max(1, f.height >> 1)
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let r = 0, g = 0, b = 0, a = 0
      for (let k = 0; k < 4; k++) {
        const p = (Math.min(f.height - 1, y * 2 + (k >> 1)) * f.width + Math.min(f.width - 1, x * 2 + (k & 1))) * 4
        const al = f.data[p + 3]
        r += f.data[p] * al
        g += f.data[p + 1] * al
        b += f.data[p + 2] * al
        a += al
      }
      const q = (y * width + x) * 4
      if (a) data.set([r / a, g / a, b / a, a / 4], q)
    }
  }
  return { data, width, height }
}

/**
 * Rellena un lienzo de ancho × alto muestreando la fuente (bilineal, con el color
 * premultiplicado). `inversa` lleva de destino a fuente, ambos en sus propios
 * píxeles. Fuera de la fuente vale `fondo` (transparente si no se indica).
 */
export function deformar(f: Fuente, inversa: Homografia, ancho: number, alto: number, fondo = 0): Uint8ClampedArray {
  const salida = new Uint8ClampedArray(ancho * alto * 4)
  const [a, b, c, d, e, ff, g, h, i] = inversa
  const { data, width, height } = f
  for (let y = 0; y < alto; y++) {
    const py = y + 0.5
    for (let x = 0; x < ancho; x++) {
      const px = x + 0.5
      const w = g * px + h * py + i
      const u = (a * px + b * py + c) / w - 0.5, v = (d * px + e * py + ff) / w - 0.5
      const q = (y * ancho + x) * 4
      if (!(u > -1 && v > -1 && u < width && v < height)) {
        if (fondo) salida.fill(fondo, q, q + 4)
        continue
      }
      const ix = Math.floor(u), iy = Math.floor(v), fx = u - ix, fy = v - iy
      let r = 0, gg = 0, bb = 0, al = 0
      for (let k = 0; k < 4; k++) {
        const cx = ix + (k & 1), cy = iy + (k >> 1)
        const peso = (k & 1 ? fx : 1 - fx) * (k >> 1 ? fy : 1 - fy)
        if (!peso) continue
        if (cx < 0 || cy < 0 || cx >= width || cy >= height) {
          al += fondo * peso
          r += 255 * fondo * peso
          gg += 255 * fondo * peso
          bb += 255 * fondo * peso
          continue
        }
        const p = (cy * width + cx) * 4
        const pa = data[p + 3] * peso
        al += pa
        r += data[p] * pa
        gg += data[p + 1] * pa
        bb += data[p + 2] * pa
      }
      if (al > 0) {
        salida[q] = r / al
        salida[q + 1] = gg / al
        salida[q + 2] = bb / al
        salida[q + 3] = al
      }
    }
  }
  return salida
}
