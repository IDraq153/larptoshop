// Degradados: paradas de color y de opacidad, y las cinco formas. Puro.
import { hexARgb } from './color.ts'
import { ruido } from '../pincel/puntas.ts'
import type { Punto } from './tipos.ts'

export type FormaDegradado = 'lineal' | 'radial' | 'angular' | 'reflejado' | 'diamante'

/** Los colores «frontal» y «fondo» siguen a las muestras de la barra. */
export interface ParadaColor { pos: number; color: string }
export interface ParadaOpacidad { pos: number; alfa: number }
export interface Degradado { nombre: string; colores: readonly ParadaColor[]; opacidades: readonly ParadaOpacidad[] }

const opaco: ParadaOpacidad[] = [{ pos: 0, alfa: 1 }, { pos: 1, alfa: 1 }]
const repartidos = (nombre: string, ...colores: string[]): Degradado =>
  ({ nombre, colores: colores.map((color, i) => ({ pos: i / (colores.length - 1), color })), opacidades: opaco })

export const PREAJUSTES_DEGRADADO: readonly Degradado[] = [
  repartidos('Frontal a fondo', 'frontal', 'fondo'),
  { nombre: 'Frontal a transparente', colores: [{ pos: 0, color: 'frontal' }, { pos: 1, color: 'frontal' }], opacidades: [{ pos: 0, alfa: 1 }, { pos: 1, alfa: 0 }] },
  repartidos('Negro a blanco', '#000000', '#ffffff'),
  repartidos('Atardecer', '#2b1055', '#d53369', '#f7971e', '#ffd200'),
  repartidos('Océano', '#000428', '#004e92', '#43c6ac', '#f8ffae'),
  repartidos('Bosque', '#0f2a17', '#2e6b34', '#a8c66c'),
  repartidos('Fuego', '#1a0000', '#b31217', '#ff8008', '#fff3b0'),
  repartidos('Arcoíris', '#ff0000', '#ffff00', '#00ff00', '#00ffff', '#0000ff', '#ff00ff', '#ff0000'),
  { nombre: 'Cromo', colores: [{ pos: 0, color: '#e8eef4' }, { pos: 0.45, color: '#5b7288' }, { pos: 0.5, color: '#1d2b3a' }, { pos: 0.55, color: '#c9a36a' }, { pos: 1, color: '#fdf6e3' }], opacidades: opaco },
  repartidos('Violeta y naranja', '#41295a', '#ff7a18'),
  repartidos('Acero', '#232526', '#8e9eab', '#eef2f3'),
  repartidos('Pastel', '#f6d5f7', '#fbe9d7', '#d4f1f4'),
  { nombre: 'Franjas transparentes', colores: [{ pos: 0, color: 'frontal' }, { pos: 1, color: 'frontal' }],
    opacidades: Array.from({ length: 10 }, (_, i) => ({ pos: (Math.floor((i + 1) / 2)) / 5, alfa: Math.floor(i / 2) % 2 ? 0 : 1 })) },
]

export const MAX_PARADAS = 20

/** Posición 0–1 en el degradado del punto (x, y) para un arrastre de `a` a `b`. */
export function posicion(forma: FormaDegradado, a: Punto, b: Punto, x: number, y: number): number {
  const vx = b.x - a.x, vy = b.y - a.y
  const l2 = vx * vx + vy * vy || 1
  const dx = x - a.x, dy = y - a.y
  let t: number
  if (forma === 'lineal') t = (dx * vx + dy * vy) / l2
  else if (forma === 'reflejado') t = Math.abs(dx * vx + dy * vy) / l2
  else if (forma === 'radial') t = Math.sqrt((dx * dx + dy * dy) / l2)
  else if (forma === 'diamante') t = (Math.abs(dx * vx + dy * vy) + Math.abs(dy * vx - dx * vy)) / l2
  // Angular: una vuelta completa en sentido antihorario desde la línea arrastrada.
  else t = (((Math.atan2(vy, vx) - Math.atan2(dy, dx)) / (Math.PI * 2)) % 1 + 1) % 1
  return t < 0 ? 0 : t > 1 ? 1 : t
}

function interpolar<T extends { pos: number }>(paradas: readonly T[], t: number, valor: (p: T) => number): number {
  if (t <= paradas[0].pos) return valor(paradas[0])
  for (let i = 1; i < paradas.length; i++) {
    const a = paradas[i - 1], b = paradas[i]
    if (t <= b.pos) return b.pos === a.pos ? valor(b) : valor(a) + (valor(b) - valor(a)) * ((t - a.pos) / (b.pos - a.pos))
  }
  return valor(paradas[paradas.length - 1])
}

export const colorReal = (color: string, frontal: string, fondo: string) => (color === 'frontal' ? frontal : color === 'fondo' ? fondo : color)

export const TRAMOS = 2048

/** Tabla RGBA (sin redondear el color, para poder tramar) de `TRAMOS` entradas. */
export function tabla(d: Degradado, frontal: string, fondo: string, invertir = false, transparencia = true): Float32Array {
  const colores = [...d.colores].sort((a, b) => a.pos - b.pos).map((p) => ({ pos: p.pos, rgb: hexARgb(colorReal(p.color, frontal, fondo)) }))
  const opacidades = [...d.opacidades].sort((a, b) => a.pos - b.pos)
  const salida = new Float32Array(TRAMOS * 4)
  for (let i = 0; i < TRAMOS; i++) {
    const t = invertir ? 1 - i / (TRAMOS - 1) : i / (TRAMOS - 1)
    for (let c = 0; c < 3; c++) salida[i * 4 + c] = interpolar(colores, t, (p) => p.rgb[c])
    salida[i * 4 + 3] = transparencia ? interpolar(opacidades, t, (p) => p.alfa) * 255 : 255
  }
  return salida
}

/**
 * Rellena `datos` (ancho × alto). `paso` es cuántos píxeles del documento mide
 * cada uno de la salida (vistas previas reducidas).
 */
export function pintarDegradado(
  datos: Uint8ClampedArray, ancho: number, alto: number, forma: FormaDegradado, a: Punto, b: Punto,
  lut: Float32Array, tramado: boolean, paso = 1,
): void {
  // Ruido de ±½ nivel precalculado: rompe las bandas sin cambiar el tono.
  const ruidos = tramado ? Float32Array.from({ length: 64 * 64 }, (_, i) => ruido(i % 64, i >> 6, 21) - 0.5) : null
  let i = 0
  for (let y = 0; y < alto; y++) {
    const py = (y + 0.5) * paso
    for (let x = 0; x < ancho; x++, i += 4) {
      const t = (posicion(forma, a, b, (x + 0.5) * paso, py) * (TRAMOS - 1) + 0.5) | 0
      const k = t * 4
      const r = ruidos ? ruidos[((y & 63) << 6) | (x & 63)] : 0
      datos[i] = lut[k] + r
      datos[i + 1] = lut[k + 1] + r
      datos[i + 2] = lut[k + 2] + r
      datos[i + 3] = lut[k + 3] + r * (lut[k + 3] > 0 && lut[k + 3] < 255 ? 1 : 0)
    }
  }
}

// ---- Edición de paradas ----
type Lista = 'colores' | 'opacidades'
const limitar = (v: number) => Math.min(1, Math.max(0, v))

/** Añade una parada en `pos` con el valor que tenía ahí el degradado. */
export function anadirParada(d: Degradado, lista: Lista, pos: number, frontal = '#000000', fondo = '#ffffff'): { degradado: Degradado; indice: number } {
  if (d[lista].length >= MAX_PARADAS) return { degradado: d, indice: -1 }
  const p = limitar(pos)
  const i = Math.round(p * (TRAMOS - 1)) * 4
  const t = tabla(d, frontal, fondo)
  const nueva = lista === 'colores'
    ? { pos: p, color: '#' + [0, 1, 2].map((c) => Math.round(t[i + c]).toString(16).padStart(2, '0')).join('') }
    : { pos: p, alfa: Math.round((t[i + 3] / 255) * 100) / 100 }
  return { degradado: { ...d, [lista]: [...d[lista], nueva] }, indice: d[lista].length }
}

export function cambiarParada(d: Degradado, lista: Lista, indice: number, cambios: Partial<ParadaColor & ParadaOpacidad>): Degradado {
  return { ...d, [lista]: d[lista].map((p, i) => (i === indice ? { ...p, ...cambios, pos: limitar(cambios.pos ?? p.pos) } : p)) }
}

/** Siempre quedan al menos dos paradas de cada tipo. */
export function quitarParada(d: Degradado, lista: Lista, indice: number): Degradado {
  return d[lista].length <= 2 ? d : { ...d, [lista]: d[lista].filter((_, i) => i !== indice) }
}
