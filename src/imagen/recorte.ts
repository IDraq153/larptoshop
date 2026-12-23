// Geometría pura de Recortar: proporción, giro, enderezado y perspectiva.
import { girar } from '../nucleo/vista.ts'
import type { Matriz } from './geometria.ts'
import type { Cuad } from './homografia.ts'
import type { Tirador } from './marco.ts'
import type { Punto, Rect } from '../nucleo/tipos.ts'

/** Devuelve el marco con la proporción dada, sin mover el lado o esquina opuestos al tirador. */
export function ajustarProporcion(r: Rect, t: Tirador | null, razon: number): Rect {
  const soloAncho = t === 'e' || t === 'o', soloAlto = t === 'n' || t === 's'
  let ancho = r.ancho, alto = r.alto
  if (soloAncho || (!soloAlto && ancho / razon >= alto)) alto = ancho / razon
  else ancho = alto * razon
  const x = t?.includes('o') ? r.x + r.ancho - ancho : soloAlto ? r.x + (r.ancho - ancho) / 2 : r.x
  const y = t?.includes('n') ? r.y + r.alto - alto : soloAncho ? r.y + (r.alto - alto) / 2 : r.y
  return { x: Math.round(x), y: Math.round(y), ancho: Math.max(1, Math.round(ancho)), alto: Math.max(1, Math.round(alto)) }
}

/** El mayor marco con esa proporción centrado en el documento. */
export function marcoConProporcion(ancho: number, alto: number, razon: number): Rect {
  const w = Math.min(ancho, alto * razon), h = w / razon
  return { x: Math.round((ancho - w) / 2), y: Math.round((alto - h) / 2), ancho: Math.round(w), alto: Math.round(h) }
}

/**
 * Grados que hay que girar el marco para enderezar la línea trazada: la lleva a la
 * horizontal o a la vertical, lo que quede más cerca.
 */
export function anguloDeEnderezado(a: Punto, b: Punto): number {
  const g = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
  return ((((g + 45) % 90) + 90) % 90) - 45
}

/** Marco girado `angulo` que cabe entero en el documento, sin esquinas vacías. */
export function marcoEnderezado(ancho: number, alto: number, angulo: number): Rect {
  const r = (Math.abs(angulo) * Math.PI) / 180
  const cos = Math.cos(r), sin = Math.sin(r)
  const s = Math.min(ancho / (ancho * cos + alto * sin), alto / (ancho * sin + alto * cos))
  const w = Math.max(1, Math.floor(ancho * s)), h = Math.max(1, Math.floor(alto * s))
  return { x: Math.round((ancho - w) / 2), y: Math.round((alto - h) / 2), ancho: w, alto: h }
}

/** Matriz que lleva el documento al resultado de recortar el marco girado. */
export function matrizDeRecorte(marco: Rect, angulo: number): Matriz {
  const c = { x: marco.x + marco.ancho / 2, y: marco.y + marco.alto / 2 }
  const ux = girar({ x: 1, y: 0 }, -angulo), uy = girar({ x: 0, y: 1 }, -angulo)
  const d = girar(c, -angulo)
  return [ux.x, ux.y, uy.x, uy.y, marco.ancho / 2 - d.x, marco.alto / 2 - d.y]
}

/** Medidas del recorte con perspectiva: la media de los lados opuestos. */
export function medidasDeCuad([a, b, c, d]: Cuad): { ancho: number; alto: number } {
  const lado = (p: Punto, q: Punto) => Math.hypot(q.x - p.x, q.y - p.y)
  return {
    ancho: Math.max(1, Math.round((lado(a, b) + lado(d, c)) / 2)),
    alto: Math.max(1, Math.round((lado(a, d) + lado(b, c)) / 2)),
  }
}

/** Ordena cuatro puntos cualesquiera como arriba-izq, arriba-der, abajo-der, abajo-izq. */
export function ordenarEsquinas(p: readonly Punto[]): Cuad {
  const cx = p.reduce((s, q) => s + q.x, 0) / 4, cy = p.reduce((s, q) => s + q.y, 0) / 4
  const orden = [...p].sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx))
  // Empieza por la esquina más cercana al origen del cuadrante superior izquierdo.
  let i0 = 0
  orden.forEach((q, i) => { if (q.x + q.y < orden[i0].x + orden[i0].y) i0 = i })
  return [0, 1, 2, 3].map((k) => orden[(i0 + k) % 4]) as unknown as Cuad
}
