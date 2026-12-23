// Selección como dato inmutable: una máscara del tamaño del documento (0–255).
// Ninguna función modifica sus entradas; «sin selección» es siempre null.
import type { Rect } from '../nucleo/tipos.ts'

export interface Seleccion {
  readonly ancho: number
  readonly alto: number
  readonly datos: Uint8Array
}

export type ModoSeleccion = 'reemplazar' | 'sumar' | 'restar' | 'intersecar'

/** Envuelve los datos; devuelve null si no hay ningún píxel seleccionado. */
export function crearSeleccion(ancho: number, alto: number, datos: Uint8Array): Seleccion | null {
  return datos.some((v) => v !== 0) ? { ancho, alto, datos } : null
}

export function seleccionarTodo(ancho: number, alto: number): Seleccion {
  return { ancho, alto, datos: new Uint8Array(ancho * alto).fill(255) }
}

export function combinar(base: Seleccion | null, nueva: Seleccion | null, modo: ModoSeleccion): Seleccion | null {
  if (modo === 'reemplazar') return nueva
  if (!base) return modo === 'sumar' ? nueva : null
  if (!nueva) return modo === 'intersecar' ? null : base
  const a = base.datos, b = nueva.datos
  const datos = new Uint8Array(a.length)
  if (modo === 'sumar') for (let i = 0; i < a.length; i++) datos[i] = a[i] > b[i] ? a[i] : b[i]
  else if (modo === 'intersecar') for (let i = 0; i < a.length; i++) datos[i] = a[i] < b[i] ? a[i] : b[i]
  else for (let i = 0; i < a.length; i++) datos[i] = a[i] < 255 - b[i] ? a[i] : 255 - b[i]
  return crearSeleccion(base.ancho, base.alto, datos)
}

export function invertir(s: Seleccion): Seleccion | null {
  const datos = new Uint8Array(s.datos.length)
  for (let i = 0; i < datos.length; i++) datos[i] = 255 - s.datos[i]
  return crearSeleccion(s.ancho, s.alto, datos)
}

const cacheLimites = new WeakMap<Seleccion, Rect>()

/** Rectángulo mínimo que contiene los píxeles seleccionados. */
export function limites(s: Seleccion): Rect {
  const previo = cacheLimites.get(s)
  if (previo) return previo
  let x0 = s.ancho, y0 = s.alto, x1 = -1, y1 = -1
  for (let y = 0; y < s.alto; y++) {
    const fila = y * s.ancho
    for (let x = 0; x < s.ancho; x++) {
      if (!s.datos[fila + x]) continue
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      y1 = y
    }
  }
  const r = x1 < 0 ? { x: 0, y: 0, ancho: 0, alto: 0 } : { x: x0, y: y0, ancho: x1 - x0 + 1, alto: y1 - y0 + 1 }
  cacheLimites.set(s, r)
  return r
}

/** Desplaza la máscara; lo que sale del documento se pierde. */
export function desplazar(s: Seleccion, dx: number, dy: number): Seleccion | null {
  const { ancho, alto } = s
  const datos = new Uint8Array(ancho * alto)
  const desde = Math.max(0, -dx), hasta = Math.min(ancho, ancho - dx)
  if (hasta > desde) {
    for (let y = Math.max(0, -dy); y < Math.min(alto, alto - dy); y++) {
      datos.set(s.datos.subarray(y * ancho + desde, y * ancho + hasta), (y + dy) * ancho + desde + dx)
    }
  }
  return crearSeleccion(ancho, alto, datos)
}

/**
 * Reparto de las teclas: las que están pulsadas AL EMPEZAR el arrastre deciden
 * el modo (Mayús suma, Alt resta, ambas intersecan); sin ellas manda la opción.
 */
export function modoDeTeclas(porDefecto: ModoSeleccion, mayus: boolean, alt: boolean): ModoSeleccion {
  if (mayus && alt) return 'intersecar'
  if (mayus) return 'sumar'
  if (alt) return 'restar'
  return porDefecto
}
