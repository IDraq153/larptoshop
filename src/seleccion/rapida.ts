// Selección rápida: desde lo que cubre el pincel crece por colores parecidos y se
// detiene en los saltos bruscos (bordes). Acotada a una ventana alrededor del pincel.
import type { ImagenRgba } from '../nucleo/relleno.ts'
import type { Punto, Rect } from '../nucleo/tipos.ts'

const MAX_GRUPOS = 12
/** Lado máximo de la ventana de crecimiento de cada toque. */
const VENTANA = 640
/** Diferencia con los colores de la muestra que aún se acepta. */
const PARECIDO = 34
/** Salto entre vecinos que ya cuenta como borde. */
const SALTO = 26

/** Colores representativos (r, g, b, a) del disco. */
function muestrear(img: ImagenRgba, c: Punto, radio: number): number[][] {
  const grupos: { suma: number[]; n: number }[] = []
  const paso = Math.max(1, Math.floor(radio / 8))
  for (let y = Math.max(0, Math.floor(c.y - radio)); y < Math.min(img.height, c.y + radio); y += paso) {
    for (let x = Math.max(0, Math.floor(c.x - radio)); x < Math.min(img.width, c.x + radio); x += paso) {
      if (Math.hypot(x + 0.5 - c.x, y + 0.5 - c.y) > radio) continue
      const p = (y * img.width + x) * 4
      const v = [img.data[p], img.data[p + 1], img.data[p + 2], img.data[p + 3]]
      let g = grupos.find((h) => h.suma.every((s, k) => Math.abs(s / h.n - v[k]) <= PARECIDO / 2))
      if (!g) {
        if (grupos.length >= MAX_GRUPOS) continue
        grupos.push((g = { suma: [0, 0, 0, 0], n: 0 }))
      }
      v.forEach((n, k) => (g.suma[k] += n))
      g.n++
    }
  }
  const total = grupos.reduce((n, g) => n + g.n, 0)
  // Un color que apenas asoma bajo el pincel no arrastra a toda su zona.
  return grupos.filter((g) => g.n >= total * 0.08).map((g) => g.suma.map((s) => s / g.n))
}

/**
 * Marca con 255 en `marcas` (del tamaño de la imagen) lo que este toque selecciona.
 * Devuelve el rectángulo recorrido, o null si el toque cae fuera.
 */
export function seleccionarRapida(img: ImagenRgba, centro: Punto, radio: number, marcas: Uint8Array): Rect | null {
  const { width, height, data } = img
  const lado = Math.min(VENTANA, Math.max(320, radio * 16))
  const alcance = Math.max(radio, lado / 2)
  const x0 = Math.max(0, Math.floor(centro.x - alcance)), x1 = Math.min(width, Math.ceil(centro.x + alcance))
  const y0 = Math.max(0, Math.floor(centro.y - alcance)), y1 = Math.min(height, Math.ceil(centro.y + alcance))
  if (x1 <= x0 || y1 <= y0) return null
  const colores = muestrear(img, centro, radio)
  if (!colores.length) return null
  const w = x1 - x0
  const vista = new Uint8Array(w * (y1 - y0))
  const parecido = (p: number) => colores.some((c) =>
    Math.abs(data[p] - c[0]) <= PARECIDO && Math.abs(data[p + 1] - c[1]) <= PARECIDO &&
    Math.abs(data[p + 2] - c[2]) <= PARECIDO && Math.abs(data[p + 3] - c[3]) <= PARECIDO)
  const salto = (a: number, b: number) => Math.max(
    Math.abs(data[a] - data[b]), Math.abs(data[a + 1] - data[b + 1]), Math.abs(data[a + 2] - data[b + 2]), Math.abs(data[a + 3] - data[b + 3]))
  const cola: number[] = []
  const tomar = (x: number, y: number) => {
    vista[(y - y0) * w + x - x0] = 1
    marcas[y * width + x] = 255
    cola.push(y * width + x)
  }
  // Semillas: el núcleo del disco; la orla solo si su color es de la muestra.
  for (let y = Math.max(y0, Math.floor(centro.y - radio)); y < Math.min(y1, centro.y + radio); y++) {
    for (let x = Math.max(x0, Math.floor(centro.x - radio)); x < Math.min(x1, centro.x + radio); x++) {
      if (Math.hypot(x + 0.5 - centro.x, y + 0.5 - centro.y) <= radio && parecido((y * width + x) * 4)) tomar(x, y)
    }
  }
  for (let k = 0; k < cola.length; k++) {
    const i = cola[k]
    const x = i % width, y = (i - x) / width
    for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
      if (nx < x0 || ny < y0 || nx >= x1 || ny >= y1 || vista[(ny - y0) * w + nx - x0]) continue
      const p = (ny * width + nx) * 4
      if (parecido(p) && salto(i * 4, p) <= SALTO) tomar(nx, ny)
    }
  }
  return { x: x0, y: y0, ancho: w, alto: y1 - y0 }
}
