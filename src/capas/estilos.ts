// Estilos de capa: definiciones, límites, medidas y el cálculo puro de los píxeles.
// La forma de la que nacen es el alfa de la capa ya recortado por su máscara; la
// opacidad y el modo de la capa se aplican después al conjunto (capa y estilos).
import type { Rect } from '../nucleo/tipos.ts'

export type PosicionTrazo = 'exterior' | 'interior' | 'centro'
interface Base { readonly activo: boolean; readonly color: string; readonly opacidad: number }
export interface Sombra extends Base { readonly angulo: number; readonly distancia: number; readonly tamano: number }
export interface Resplandor extends Base { readonly tamano: number }
export interface TrazoEstilo extends Base { readonly tamano: number; readonly posicion: PosicionTrazo }
export type Superposicion = Base

export interface Estilos {
  readonly sombra?: Sombra
  readonly resplandor?: Resplandor
  readonly trazo?: TrazoEstilo
  readonly color?: Superposicion
}

export type ClaveEstilo = keyof Estilos
export const NOMBRES_ESTILO: Record<ClaveEstilo, string> = {
  sombra: 'Sombra paralela', resplandor: 'Resplandor exterior', trazo: 'Trazo', color: 'Superposición de color',
}

export const ESTILOS_INICIALES: Required<Estilos> = {
  sombra: { activo: true, color: '#000000', opacidad: 60, angulo: 120, distancia: 8, tamano: 8 },
  resplandor: { activo: true, color: '#fff3a8', opacidad: 75, tamano: 12 },
  trazo: { activo: true, color: '#000000', opacidad: 100, tamano: 3, posicion: 'exterior' },
  color: { activo: true, color: '#e04040', opacidad: 100 },
}

/** Rango de cada número, también para validar proyectos. */
export const LIMITES_ESTILO: Record<ClaveEstilo, Record<string, readonly [number, number]>> = {
  sombra: { opacidad: [0, 100], angulo: [-180, 180], distancia: [0, 250], tamano: [0, 100] },
  resplandor: { opacidad: [0, 100], tamano: [0, 100] },
  trazo: { opacidad: [0, 100], tamano: [1, 100] },
  color: { opacidad: [0, 100] },
}

export const tieneEstilos = (e: Estilos | undefined): e is Estilos =>
  !!e && Object.values(e).some((v) => (v as Base | undefined)?.activo)

/** Lee estilos de una fuente no fiable; devuelve null si algo no es válido. */
export function leerEstilos(v: unknown): Estilos | null {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return null
  const salida: Record<string, unknown> = {}
  for (const [clave, valor] of Object.entries(v)) {
    if (!Object.hasOwn(LIMITES_ESTILO, clave) || typeof valor !== 'object' || valor === null) return null
    const e = valor as Record<string, unknown>
    if (typeof e.activo !== 'boolean' || typeof e.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(e.color)) return null
    const limpio: Record<string, unknown> = { activo: e.activo, color: e.color }
    for (const [campo, [min, max]] of Object.entries(LIMITES_ESTILO[clave as ClaveEstilo])) {
      const n = e[campo]
      if (typeof n !== 'number' || !(n >= min && n <= max)) return null
      limpio[campo] = n
    }
    if (clave === 'trazo') {
      if (e.posicion !== 'exterior' && e.posicion !== 'interior' && e.posicion !== 'centro') return null
      limpio.posicion = e.posicion
    }
    salida[clave] = limpio
  }
  return salida as Estilos
}

/** Al escalar la imagen, las medidas en píxeles escalan con ella. */
export function escalarEstilos(e: Estilos, f: number): Estilos {
  const n = (v: number, [min, max]: readonly [number, number]) => Math.min(max, Math.max(min, Math.round(v * f)))
  const { sombra: s, resplandor: r, trazo: t } = e
  return {
    ...e,
    ...(s && { sombra: { ...s, distancia: n(s.distancia, LIMITES_ESTILO.sombra.distancia), tamano: n(s.tamano, LIMITES_ESTILO.sombra.tamano) } }),
    ...(r && { resplandor: { ...r, tamano: n(r.tamano, LIMITES_ESTILO.resplandor.tamano) } }),
    ...(t && { trazo: { ...t, tamano: n(t.tamano, LIMITES_ESTILO.trazo.tamano) } }),
  }
}

/** Desplazamiento de la sombra: el ángulo indica de dónde viene la luz. */
export function desfaseSombra(s: Sombra): { dx: number; dy: number } {
  const rad = (s.angulo * Math.PI) / 180
  return { dx: Math.round(-Math.cos(rad) * s.distancia) || 0, dy: Math.round(Math.sin(rad) * s.distancia) || 0 }
}

/**
 * Píxeles que hay que mirar alrededor de un punto para calcularlo; es también lo que
 * los efectos pueden sobresalir de la capa.
 */
export function margenDeEstilos(e: Estilos | undefined): number {
  if (!tieneEstilos(e)) return 0
  let m = 0
  if (e.sombra?.activo) {
    const { dx, dy } = desfaseSombra(e.sombra)
    m = Math.max(m, Math.max(Math.abs(dx), Math.abs(dy)) + e.sombra.tamano)
  }
  if (e.resplandor?.activo) m = Math.max(m, e.resplandor.tamano)
  if (e.trazo?.activo) m = Math.max(m, e.trazo.tamano)
  return m + 2
}

/** Zona que puede ocupar una capa con sus estilos. */
export function limitesConEstilos(r: Rect, e: Estilos | undefined): Rect {
  const m = margenDeEstilos(e)
  return { x: r.x - m, y: r.y - m, ancho: r.ancho + m * 2, alto: r.alto + m * 2 }
}

// ---- Cálculo sobre el alfa ----

/** Distancia al cuadrado de cada píxel al más cercano que cumpla (exacta, en dos pasadas). */
function distancias(alfa: Uint8Array, w: number, h: number, dentro: boolean): Float64Array {
  const LEJOS = 1e9
  const d = new Float64Array(w * h)
  for (let i = 0; i < d.length; i++) d[i] = (alfa[i] >= 128) === dentro ? 0 : LEJOS
  const lado = Math.max(w, h)
  const f = new Float64Array(lado), v = new Int32Array(lado), z = new Float64Array(lado + 1)
  const pasada = (n: number, inicio: number, salto: number) => {
    for (let i = 0; i < n; i++) f[i] = d[inicio + i * salto]
    let k = 0
    v[0] = 0
    z[0] = -Infinity
    z[1] = Infinity
    for (let q = 1; q < n; q++) {
      let s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k])
      while (s <= z[k]) {
        k--
        s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k])
      }
      v[++k] = q
      z[k] = s
      z[k + 1] = Infinity
    }
    k = 0
    for (let q = 0; q < n; q++) {
      while (z[k + 1] < q) k++
      d[inicio + q * salto] = (q - v[k]) * (q - v[k]) + f[v[k]]
    }
  }
  for (let x = 0; x < w; x++) pasada(h, x, w)
  for (let y = 0; y < h; y++) pasada(w, y * w, 1)
  return d
}

export function dilatar(alfa: Uint8Array, w: number, h: number, r: number): Uint8Array {
  const d = distancias(alfa, w, h, true)
  const salida = new Uint8Array(alfa.length)
  for (let i = 0; i < alfa.length; i++) {
    salida[i] = Math.max(alfa[i], Math.round(Math.min(1, Math.max(0, r + 1 - Math.sqrt(d[i]))) * 255))
  }
  return salida
}

export function erosionar(alfa: Uint8Array, w: number, h: number, r: number): Uint8Array {
  const d = distancias(alfa, w, h, false)
  const salida = new Uint8Array(alfa.length)
  for (let i = 0; i < alfa.length; i++) {
    salida[i] = Math.min(alfa[i], Math.round(Math.min(1, Math.max(0, Math.sqrt(d[i]) - r)) * 255))
  }
  return salida
}

/**
 * Tres medias móviles (casi gaussiano) con sumas enteras: el resultado de un píxel
 * solo depende de sus vecinos a `tamano` de distancia, así que recalcular una zona
 * da exactamente lo mismo que calcular la imagen entera.
 */
export function desenfocarAlfa(alfa: Uint8Array, w: number, h: number, tamano: number): Uint8Array {
  if (tamano <= 0) return alfa
  const radios = [Math.floor((tamano + 2) / 3), Math.floor((tamano + 1) / 3), Math.floor(tamano / 3)].filter((r) => r > 0)
  let origen = alfa.slice(), destino = new Uint8Array(alfa.length)
  const media = (n: number, lineas: number, salto: number, linea: number, r: number) => {
    const lado = r * 2 + 1
    for (let l = 0; l < lineas; l++) {
      const base = l * linea
      let suma = 0
      for (let i = 0; i <= r && i < n; i++) suma += origen[base + i * salto]
      for (let i = 0; i < n; i++) {
        destino[base + i * salto] = ((suma * 2 + lado) / (lado * 2)) | 0
        if (i + r + 1 < n) suma += origen[base + (i + r + 1) * salto]
        if (i - r >= 0) suma -= origen[base + (i - r) * salto]
      }
    }
    ;[origen, destino] = [destino, origen]
  }
  for (const r of radios) media(w, h, 1, w, r)
  for (const r of radios) media(h, w, w, 1, r)
  return origen
}

const rgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16)
  return [n >> 16, (n >> 8) & 255, n & 255]
}

/** `color` con alfa `a` (0–1) encima de lo que hay en el píxel `p`. */
function encima(d: Uint8ClampedArray, p: number, r: number, g: number, b: number, a: number): void {
  if (a <= 0) return
  const da = (d[p + 3] / 255) * (1 - a)
  const sale = a + da
  d[p] = (r * a + d[p] * da) / sale
  d[p + 1] = (g * a + d[p + 1] * da) / sale
  d[p + 2] = (b * a + d[p + 2] * da) / sale
  d[p + 3] = sale * 255
}

/**
 * Pinta la capa con sus estilos. `contenido` es una ventana RGBA de `w` × `h` (la
 * capa ya enmascarada); se devuelve el rectángulo `r` de esa ventana. Para que el
 * resultado sea exacto, la ventana debe sobrepasar a `r` en el margen de los estilos.
 */
export function aplicarEstilos(contenido: Uint8ClampedArray, w: number, h: number, r: Rect, e: Estilos): Uint8ClampedArray {
  const salida = new Uint8ClampedArray(r.ancho * r.alto * 4)
  const alfa = new Uint8Array(w * h)
  let algo = false
  for (let i = 0; i < alfa.length; i++) {
    alfa[i] = contenido[i * 4 + 3]
    if (alfa[i]) algo = true
  }
  if (!algo) return salida

  /** Recorre `r` dando la posición en la ventana y en la salida. */
  const recorrer = (fn: (i: number, p: number) => void) => {
    for (let y = 0; y < r.alto; y++) {
      for (let x = 0; x < r.ancho; x++) fn((y + r.y) * w + x + r.x, (y * r.ancho + x) * 4)
    }
  }
  const detras = (forma: Uint8Array, color: string, opacidad: number, dx = 0, dy = 0, ganancia = 1) => {
    const [cr, cg, cb] = rgb(color)
    const k = opacidad / 100 / 255
    for (let y = 0; y < r.alto; y++) {
      const oy = y + r.y - dy
      if (oy < 0 || oy >= h) continue
      for (let x = 0; x < r.ancho; x++) {
        const ox = x + r.x - dx
        if (ox < 0 || ox >= w) continue
        const v = forma[oy * w + ox]
        if (v) encima(salida, (y * r.ancho + x) * 4, cr, cg, cb, Math.min(255, v * ganancia) * k)
      }
    }
  }

  const { sombra, resplandor, trazo, color } = e
  if (sombra?.activo) {
    const { dx, dy } = desfaseSombra(sombra)
    detras(desenfocarAlfa(alfa, w, h, sombra.tamano), sombra.color, sombra.opacidad, dx, dy)
  }
  if (resplandor?.activo) {
    const mitad = Math.floor(resplandor.tamano / 2)
    const forma = desenfocarAlfa(mitad ? dilatar(alfa, w, h, mitad) : alfa, w, h, resplandor.tamano - mitad)
    detras(forma, resplandor.color, resplandor.opacidad, 0, 0, 1.5)
  }
  let interior: Uint8Array | null = null
  if (trazo?.activo) {
    const fuera = trazo.posicion === 'exterior' ? trazo.tamano : trazo.posicion === 'centro' ? trazo.tamano / 2 : 0
    const adentro = trazo.tamano - fuera
    if (fuera) detras(dilatar(alfa, w, h, fuera), trazo.color, trazo.opacidad)
    if (adentro) interior = erosionar(alfa, w, h, adentro)
  }

  // La capa, teñida por la superposición y el trazo interior sin cambiar su alfa.
  const tinte = color?.activo ? rgb(color.color) : null
  const borde = interior ? rgb(trazo!.color) : null
  const kt = tinte ? color!.opacidad / 100 : 0
  const pieza = new Uint8ClampedArray(4)
  recorrer((i, p) => {
    const a = alfa[i]
    if (!a) return
    const q = i * 4
    let cr = contenido[q], cg = contenido[q + 1], cb = contenido[q + 2]
    if (tinte) {
      cr += (tinte[0] - cr) * kt
      cg += (tinte[1] - cg) * kt
      cb += (tinte[2] - cb) * kt
    }
    if (borde) {
      const k = (1 - interior![i] / a) * (trazo!.opacidad / 100)
      cr += (borde[0] - cr) * k
      cg += (borde[1] - cg) * k
      cb += (borde[2] - cb) * k
    }
    pieza[0] = cr
    pieza[1] = cg
    pieza[2] = cb
    encima(salida, p, pieza[0], pieza[1], pieza[2], a / 255)
  })
  return salida
}
