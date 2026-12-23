// Selecciones por color: Extender, Similar y Gama de colores. Funciones puras.
import { crearSeleccion, type Seleccion } from './mascara.ts'
import type { ImagenRgba } from '../nucleo/relleno.ts'

const PASO = 8, NIVELES = 32

/** Rejilla de colores (32 niveles por canal) a `tolerancia` de alguno de los seleccionados. */
function coloresCercanos(imagen: ImagenRgba, s: Seleccion, tolerancia: number): (p: number) => boolean {
  const rejilla = new Uint8Array(NIVELES ** 3)
  const d = imagen.data
  const indice = (r: number, g: number, b: number) => (r * NIVELES + g) * NIVELES + b
  for (let i = 0; i < s.datos.length; i++) {
    if (s.datos[i] < 128 || !d[i * 4 + 3]) continue
    rejilla[indice(d[i * 4] >> 3, d[i * 4 + 1] >> 3, d[i * 4 + 2] >> 3)] = 1
  }
  const alcance = Math.round(tolerancia / PASO)
  // Dilatación separable de la rejilla, canal a canal.
  for (const salto of [NIVELES * NIVELES, NIVELES, 1]) {
    const antes = rejilla.slice()
    for (let i = 0; i < rejilla.length; i++) {
      if (!antes[i]) continue
      const c = Math.floor(i / salto) % NIVELES
      for (let k = Math.max(-alcance, -c); k <= Math.min(alcance, NIVELES - 1 - c); k++) rejilla[i + k * salto] = 1
    }
  }
  return (p) => d[p * 4 + 3] > 0 && rejilla[indice(d[p * 4] >> 3, d[p * 4 + 1] >> 3, d[p * 4 + 2] >> 3)] === 1
}

/** «Similar»: añade todos los píxeles de la imagen parecidos a los seleccionados. */
export function similar(imagen: ImagenRgba, s: Seleccion, tolerancia: number): Seleccion | null {
  const vale = coloresCercanos(imagen, s, tolerancia)
  const datos = s.datos.slice()
  for (let i = 0; i < datos.length; i++) if (datos[i] < 255 && vale(i)) datos[i] = 255
  return crearSeleccion(s.ancho, s.alto, datos)
}

/** «Extender»: como Similar, pero solo lo contiguo a la selección. */
export function extender(imagen: ImagenRgba, s: Seleccion, tolerancia: number): Seleccion | null {
  const vale = coloresCercanos(imagen, s, tolerancia)
  const { ancho, alto } = s
  const datos = s.datos.slice()
  const pila: number[] = []
  const probar = (j: number) => {
    if (datos[j] < 255 && vale(j)) {
      datos[j] = 255
      pila.push(j)
    }
  }
  const vecinos = (i: number) => {
    const x = i % ancho
    if (x > 0) probar(i - 1)
    if (x < ancho - 1) probar(i + 1)
    if (i >= ancho) probar(i - ancho)
    if (i < ancho * (alto - 1)) probar(i + ancho)
  }
  for (let i = 0; i < s.datos.length; i++) if (s.datos[i] >= 128) vecinos(i)
  while (pila.length) vecinos(pila.pop()!)
  return crearSeleccion(ancho, alto, datos)
}

export type Color = readonly [number, number, number]

/**
 * Gama de colores: opaco hasta la mitad de la tolerancia y en rampa hasta ella,
 * medido como la mayor diferencia de canal con la muestra más cercana.
 */
export function gamaDeColores(imagen: ImagenRgba, muestras: readonly Color[], tolerancia: number): Seleccion | null {
  const { data, width, height } = imagen
  const datos = new Uint8Array(width * height)
  if (!muestras.length) return null
  const t = Math.max(1, tolerancia)
  for (let i = 0; i < datos.length; i++) {
    const p = i * 4
    if (!data[p + 3]) continue
    let d = 256
    for (const [r, g, b] of muestras) d = Math.min(d, Math.max(Math.abs(data[p] - r), Math.abs(data[p + 1] - g), Math.abs(data[p + 2] - b)))
    const v = d <= t / 2 ? 1 : d >= t ? 0 : (t - d) / (t / 2)
    datos[i] = Math.round(v * data[p + 3])
  }
  return crearSeleccion(width, height, datos)
}
