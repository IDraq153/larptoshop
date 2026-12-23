// Deformación proyectiva de un lienzo: prepara los píxeles y llama al remuestreo puro.
import { contexto, crearLienzo } from '../nucleo/lienzo.ts'
import { aplicarH, deformar, invertirH, reducirMitad, type Fuente, type Homografia } from './homografia.ts'
import type { Rect } from '../nucleo/tipos.ts'

const niveles = new WeakMap<HTMLCanvasElement, Fuente[]>()

/** Los píxeles del lienzo a la mitad `n` veces; se guardan para no releerlos al arrastrar. */
function nivel(l: HTMLCanvasElement, n: number): Fuente {
  let lista = niveles.get(l)
  if (!lista) {
    const copia = crearLienzo(l.width, l.height)
    const g = contexto(copia, true)
    g.drawImage(l, 0, 0)
    niveles.set(l, (lista = [g.getImageData(0, 0, l.width, l.height)]))
  }
  while (lista.length <= n) lista.push(reducirMitad(lista[lista.length - 1]))
  return lista[n]
}

/**
 * Deforma `lienzo`, que ocupa `origen` en el documento, con la homografía `h` y
 * devuelve la zona `destino` a la escala pedida. `fondo` es el valor de fuera.
 */
export function deformarLienzo(
  lienzo: HTMLCanvasElement, origen: Rect, h: Homografia, destino: Rect, escala = 1, fondo = 0,
): HTMLCanvasElement {
  const ancho = Math.max(1, Math.ceil(destino.ancho * escala)), alto = Math.max(1, Math.ceil(destino.alto * escala))
  // Cuánto se reduce: con menos de la mitad conviene promediar antes de muestrear.
  const q = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => aplicarH(h, { x: origen.x + u * origen.ancho, y: origen.y + v * origen.alto }))
  const area = Math.abs(q.reduce((s, p, i) => s + p.x * q[(i + 1) % 4].y - q[(i + 1) % 4].x * p.y, 0)) / 2
  const factor = Math.sqrt((area * escala * escala) / (origen.ancho * origen.alto)) || 1
  const n = Math.max(0, Math.min(6, Math.floor(Math.log2(1 / factor))))
  const fuente = nivel(lienzo, n)
  const kx = fuente.width / lienzo.width, ky = fuente.height / lienzo.height
  // destino (píxeles) → documento → inversa de h → fuente (píxeles del nivel).
  const [a, b, c, d, e, f, g, hh, i] = invertirH(h)
  const paso = 1 / escala
  const A = a * paso, B = b * paso, C = a * destino.x + b * destino.y + c
  const D = d * paso, E = e * paso, F = d * destino.x + e * destino.y + f
  const G = g * paso, H = hh * paso, I = g * destino.x + hh * destino.y + i
  const inversa = [
    (A - origen.x * G) * kx, (B - origen.x * H) * kx, (C - origen.x * I) * kx,
    (D - origen.y * G) * ky, (E - origen.y * H) * ky, (F - origen.y * I) * ky,
    G, H, I,
  ]
  const salida = crearLienzo(ancho, alto)
  contexto(salida).putImageData(new ImageData(deformar(fuente, inversa, ancho, alto, fondo) as Uint8ClampedArray<ArrayBuffer>, ancho, alto), 0, 0)
  return salida
}
