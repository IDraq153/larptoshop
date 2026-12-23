// Sustitución de color y borrador de fondos: qué píxeles se parecen a la muestra
// dentro de un sello, y cómo se cambia su color conservando la textura. Puro.
import type { Punta } from '../pincel/puntas.ts'

export type Limites = 'contiguo' | 'no-contiguo' | 'bordes'
export type ModoColor = 'tono' | 'saturacion' | 'color' | 'luminosidad'
export type Rgb = readonly [number, number, number]

/** Diferencia (0–255) entre un píxel y un color: la mayor de los tres canales. */
export function diferencia(datos: Uint8ClampedArray, i: number, c: Rgb): number {
  return Math.max(Math.abs(datos[i] - c[0]), Math.abs(datos[i + 1] - c[1]), Math.abs(datos[i + 2] - c[2]))
}

/** Salto entre vecinos a partir del cual «Hallar bordes» no pasa. */
const SALTO_DE_BORDE = 40

export interface OpcionesZona {
  muestra: Rgb
  /** 0–100 %. */
  tolerancia: number
  limites: Limites
  /** Color que no se toca (borrador de fondos con «Proteger color frontal»). */
  protegido?: Rgb | null
}

/**
 * Acumula en `fuerza` (0–255, del tamaño de la imagen) cuánto afecta el sello a
 * cada píxel: los parecidos a la muestra, con el borde de la tolerancia suavizado.
 */
export function marcarZona(
  datos: Uint8ClampedArray, ancho: number, alto: number, fuerza: Uint8Array,
  punta: Punta, x0: number, y0: number, o: OpcionesZona,
): void {
  const tol = (o.tolerancia / 100) * 255
  const w = punta.ancho, h = punta.alto
  const visto = new Uint8Array(w * h)
  const valor = (x: number, y: number): number => {
    const i = (y * ancho + x) * 4
    if (!datos[i + 3]) return 0
    if (o.protegido && diferencia(datos, i, o.protegido) <= Math.max(8, tol * 0.25)) return 0
    const d = diferencia(datos, i, o.muestra)
    return d <= tol ? 1 : d < tol + 16 ? (tol + 16 - d) / 16 : 0
  }
  const apuntar = (px: number, py: number, v: number) => {
    const k = (y0 + py) * ancho + x0 + px
    const f = Math.round(v * punta.alfa[py * w + px])
    if (f > fuerza[k]) fuerza[k] = f
  }
  const dentro = (px: number, py: number) =>
    px >= 0 && py >= 0 && px < w && py < h && punta.alfa[py * w + px] > 0 && x0 + px >= 0 && y0 + py >= 0 && x0 + px < ancho && y0 + py < alto

  if (o.limites === 'no-contiguo') {
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) if (dentro(px, py)) apuntar(px, py, valor(x0 + px, y0 + py))
    }
    return
  }
  // Se crece desde el centro del sello.
  const cx = Math.floor(w / 2), cy = Math.floor(h / 2)
  if (!dentro(cx, cy)) return
  const pila = [cy * w + cx]
  visto[pila[0]] = 1
  while (pila.length) {
    const p = pila.pop()!
    const px = p % w, py = (p - px) / w
    const v = valor(x0 + px, y0 + py)
    if (!v) continue
    apuntar(px, py, v)
    const i = ((y0 + py) * ancho + x0 + px) * 4
    for (const [nx, ny] of [[px - 1, py], [px + 1, py], [px, py - 1], [px, py + 1]]) {
      if (!dentro(nx, ny) || visto[ny * w + nx]) continue
      if (o.limites === 'bordes') {
        const j = ((y0 + ny) * ancho + x0 + nx) * 4
        if (diferencia(datos, j, [datos[i], datos[i + 1], datos[i + 2]]) > SALTO_DE_BORDE) continue
      }
      visto[ny * w + nx] = 1
      pila.push(ny * w + nx)
    }
  }
}

// ---- Modos no separables (los de la especificación de composición de la W3C) ----
const lum = (r: number, g: number, b: number) => 0.3 * r + 0.59 * g + 0.11 * b
const sat = (r: number, g: number, b: number) => Math.max(r, g, b) - Math.min(r, g, b)

function conLuminosidad(r: number, g: number, b: number, l: number): [number, number, number] {
  const d = l - lum(r, g, b)
  r += d
  g += d
  b += d
  const n = Math.min(r, g, b), x = Math.max(r, g, b)
  if (n < 0) {
    const k = l / (l - n)
    r = l + (r - l) * k
    g = l + (g - l) * k
    b = l + (b - l) * k
  }
  if (x > 255) {
    const k = (255 - l) / (x - l)
    r = l + (r - l) * k
    g = l + (g - l) * k
    b = l + (b - l) * k
  }
  return [r, g, b]
}

function conSaturacion(r: number, g: number, b: number, s: number): [number, number, number] {
  const n = Math.min(r, g, b), x = Math.max(r, g, b)
  if (x === n) return [0, 0, 0]
  const f = (v: number) => ((v - n) * s) / (x - n)
  return [f(r), f(g), f(b)]
}

/** Aplica al píxel `base` el tono, la saturación, el color o la luminosidad de `color`. */
export function mezclarColor(base: Rgb, color: Rgb, modo: ModoColor): [number, number, number] {
  const [r, g, b] = base
  const [R, G, B] = color
  if (modo === 'color') return conLuminosidad(R, G, B, lum(r, g, b))
  if (modo === 'luminosidad') return conLuminosidad(r, g, b, lum(R, G, B))
  if (modo === 'tono') return conLuminosidad(...conSaturacion(R, G, B, sat(r, g, b)), lum(r, g, b))
  return conLuminosidad(...conSaturacion(r, g, b, sat(R, G, B)), lum(r, g, b))
}

/** Escribe en `salida` el color sustituido según la fuerza, dentro del rectángulo. */
export function sustituir(
  original: Uint8ClampedArray, salida: Uint8ClampedArray, ancho: number, fuerza: Uint8Array,
  color: Rgb, modo: ModoColor, opacidad: number, seleccion: Uint8Array | null,
  x0: number, y0: number, x1: number, y1: number,
): void {
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const k = y * ancho + x
      if (!fuerza[k]) continue
      const a = (fuerza[k] / 255) * opacidad * (seleccion ? seleccion[k] / 255 : 1)
      const i = k * 4
      const base: Rgb = [original[i], original[i + 1], original[i + 2]]
      const nuevo = mezclarColor(base, color, modo)
      for (let c = 0; c < 3; c++) salida[i + c] = base[c] + (nuevo[c] - base[c]) * a
    }
  }
}

/** Borrador de fondos: el alfa baja según la fuerza. */
export function borrarFondo(
  original: Uint8ClampedArray, salida: Uint8ClampedArray, ancho: number, fuerza: Uint8Array, seleccion: Uint8Array | null,
  x0: number, y0: number, x1: number, y1: number,
): void {
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const k = y * ancho + x
      if (!fuerza[k]) continue
      const a = (fuerza[k] / 255) * (seleccion ? seleccion[k] / 255 : 1)
      salida[k * 4 + 3] = original[k * 4 + 3] * (1 - a)
    }
  }
}
