// Dedo y pincel mezclador: cada sello arrastra o deposita color sobre lo que ya
// hay. Puro; trabaja con color premultiplicado para no crear halos oscuros.
import type { Punta } from '../pincel/puntas.ts'

export interface Lamina { datos: Uint8ClampedArray; ancho: number; alto: number; seleccion: Uint8Array | null }
/** Color premultiplicado: r, g, b (0–255) y alfa (0–1). */
export type Pre = [number, number, number, number]

/** Peso del sello en el píxel (0–1), contando la selección; -1 si cae fuera. */
function peso(l: Lamina, punta: Punta, px: number, py: number, x: number, y: number): number {
  if (x < 0 || y < 0 || x >= l.ancho || y >= l.alto) return -1
  const a = punta.alfa[py * punta.ancho + px] / 255
  return l.seleccion ? a * (l.seleccion[y * l.ancho + x] / 255) : a
}

/**
 * Dedo: `carga` (premultiplicada, 4 valores por píxel del sello) lleva la pintura
 * del sello anterior. Con `inicio` se llena con ese color (pintar con los dedos).
 */
export function cargarDedo(l: Lamina, punta: Punta, x0: number, y0: number, inicio: Pre | null): Float32Array {
  const carga = new Float32Array(punta.ancho * punta.alto * 4).fill(NaN)
  for (let py = 0; py < punta.alto; py++) {
    for (let px = 0; px < punta.ancho; px++) {
      const x = x0 + px, y = y0 + py, c = (py * punta.ancho + px) * 4
      if (inicio) carga.set([inicio[0] * inicio[3], inicio[1] * inicio[3], inicio[2] * inicio[3], inicio[3] * 255], c)
      else if (x >= 0 && y >= 0 && x < l.ancho && y < l.alto) {
        const i = (y * l.ancho + x) * 4
        const a = l.datos[i + 3] / 255
        carga.set([l.datos[i] * a, l.datos[i + 1] * a, l.datos[i + 2] * a, l.datos[i + 3]], c)
      }
    }
  }
  return carga
}

/** Un paso del dedo: el destino se acerca a la carga, y la carga pasa a ser el resultado. */
export function arrastrarDedo(l: Lamina, punta: Punta, x0: number, y0: number, carga: Float32Array, intensidad: number): void {
  for (let py = 0; py < punta.alto; py++) {
    for (let px = 0; px < punta.ancho; px++) {
      const x = x0 + px, y = y0 + py
      const w = peso(l, punta, px, py, x, y)
      if (w < 0) continue
      const i = (y * l.ancho + x) * 4
      const c = (py * punta.ancho + px) * 4
      const a = l.datos[i + 3] / 255
      const d = [l.datos[i] * a, l.datos[i + 1] * a, l.datos[i + 2] * a, l.datos[i + 3]]
      // Zonas fuera de la imagen al cargar: se rellenan con lo primero que se toca.
      if (Number.isNaN(carga[c])) carga.set(d, c)
      const k = w * intensidad
      for (let q = 0; q < 4; q++) {
        const v = d[q] + (carga[c + q] - d[q]) * k
        d[q] = v
        // La pintura que lleva el dedo también se va mezclando fuera del centro.
        carga[c + q] = v + (carga[c + q] - v) * intensidad
      }
      const alfa = d[3]
      const f = alfa > 0 ? 255 / alfa : 0
      l.datos[i] = d[0] * f
      l.datos[i + 1] = d[1] * f
      l.datos[i + 2] = d[2] * f
      l.datos[i + 3] = alfa
    }
  }
}

/** Color medio bajo el sello, ponderado por la punta y el alfa. */
export function colorMedio(l: Lamina, punta: Punta, x0: number, y0: number): Pre {
  let r = 0, g = 0, b = 0, a = 0, n = 0
  const salto = Math.max(1, Math.floor(punta.ancho / 24))
  for (let py = 0; py < punta.alto; py += salto) {
    for (let px = 0; px < punta.ancho; px += salto) {
      const x = x0 + px, y = y0 + py
      if (x < 0 || y < 0 || x >= l.ancho || y >= l.alto) continue
      const w = punta.alfa[py * punta.ancho + px] / 255
      if (!w) continue
      const i = (y * l.ancho + x) * 4
      const al = (l.datos[i + 3] / 255) * w
      r += l.datos[i] * al
      g += l.datos[i + 1] * al
      b += l.datos[i + 2] * al
      a += al
      n += w
    }
  }
  return a > 0 ? [r / a, g / a, b / a, a / n] : [0, 0, 0, 0]
}

export interface Mezclador {
  /** Color del depósito. */
  deposito: [number, number, number]
  /** Pintura que queda, 0–1. */
  restante: number
}

export interface AjustesMezcla { humedad: number; carga: number; mezcla: number; flujo: number }

/** Mezcla dos colores; t = 0 da el primero. */
const entre = (a: number, b: number, t: number) => a + (b - a) * t

/**
 * Un sello del pincel mezclador (porcentajes en 0–1). La humedad recoge color del
 * lienzo, «mezcla» decide cuánto pesa frente al del depósito y la carga, cuánto
 * dura la pintura. `avance` va en proporción al tamaño del pincel.
 */
export function sellarMezcla(
  l: Lamina, punta: Punta, x0: number, y0: number, m: Mezclador, o: AjustesMezcla, avance: number,
): void {
  const bajo = colorMedio(l, punta, x0, y0)
  const recogida = o.humedad * o.mezcla * bajo[3]
  const color = [0, 1, 2].map((c) => entre(m.deposito[c], bajo[c], recogida))
  // El depósito se va ensuciando con lo que recoge.
  if (bajo[3] > 0) {
    const t = Math.min(1, o.humedad * o.mezcla * bajo[3] * avance * 2)
    for (let c = 0; c < 3; c++) m.deposito[c] = entre(m.deposito[c], bajo[c], t)
  }
  // Con poca humedad la pintura cubre; con mucha, se funde con lo que hay.
  const cubre = o.flujo * m.restante * (1 - o.humedad * 0.7)
  const arrastre = o.humedad * 0.5 * (1 - m.restante * 0.5)
  for (let py = 0; py < punta.alto; py++) {
    for (let px = 0; px < punta.ancho; px++) {
      const x = x0 + px, y = y0 + py
      const w = peso(l, punta, px, py, x, y)
      if (w <= 0) continue
      const i = (y * l.ancho + x) * 4
      const a = l.datos[i + 3] / 255
      const k = w * cubre * 0.5
      // Sin pintura solo se emborrona lo que ya hay hacia el color medio.
      const s = w * arrastre * (a > 0 ? 0.35 : 0)
      const alfa = a + (1 - a) * k
      if (alfa <= 0) continue
      for (let c = 0; c < 3; c++) {
        const humedo = entre(l.datos[i + c], bajo[c], s)
        l.datos[i + c] = (humedo * a * (1 - k) + color[c] * k) / alfa
      }
      l.datos[i + 3] = alfa * 255
    }
  }
  // Con carga 100 la pintura no se acaba.
  if (o.carga < 1) m.restante = Math.max(0, m.restante - avance * (1 - o.carga) * 0.25)
}
