// Geometría pura de la transformación libre: escalar, girar y mover un rectángulo.
// El estado describe el resultado respecto al rectángulo original, así que siempre
// se remuestrea desde el original y nada se degrada durante el arrastre.
import { mapearRect, type Matriz } from './geometria.ts'
import { aplicarH, esConvexo, homografia, type Cuad, type Homografia } from './homografia.ts'
import type { Punto, Rect } from '../nucleo/tipos.ts'

export interface Libre {
  /** Centro del resultado, en el documento. */
  cx: number
  cy: number
  /** Escalas; las negativas voltean. */
  ex: number
  ey: number
  /** Grados en sentido horario. */
  angulo: number
  /** Distorsión: desplazamiento de cada esquina en píxeles del original, antes de escalar y girar. */
  esquinas?: readonly Punto[]
  /** Punto de giro, en unidades de tirador (-1…1); el centro si falta. */
  pivote?: Punto
}

export type ModoTransformar = 'libre' | 'escalar' | 'rotar' | 'sesgar' | 'distorsionar' | 'perspectiva'

/** Lado de un tirador en cada eje: -1, 0 o 1. */
export type Lado = -1 | 0 | 1
export interface Tirador { hx: Lado; hy: Lado }
export type Agarre = { tipo: 'tirador'; hx: Lado; hy: Lado } | { tipo: 'mover' } | { tipo: 'girar' } | { tipo: 'pivote' }

export const TIRADORES_LIBRES: readonly Tirador[] = [
  { hx: -1, hy: -1 }, { hx: 0, hy: -1 }, { hx: 1, hy: -1 }, { hx: 1, hy: 0 },
  { hx: 1, hy: 1 }, { hx: 0, hy: 1 }, { hx: -1, hy: 1 }, { hx: -1, hy: 0 },
]

export const LADO_TRANSFORMADO = 16384
export const PIXELES_TRANSFORMADOS = 40_000_000
const POSICION = 100_000

export const inicial = (r: Rect): Libre => ({ cx: r.x + r.ancho / 2, cy: r.y + r.alto / 2, ex: 1, ey: 1, angulo: 0 })

/** Ángulo en (-180, 180]. */
export function normalizarAngulo(g: number): number {
  const n = ((g % 360) + 360) % 360
  return n > 180 ? n - 360 : n
}

function girarVector(x: number, y: number, grados: number): Punto {
  const rad = (grados * Math.PI) / 180
  const cos = Math.cos(rad), sin = Math.sin(rad)
  return { x: x * cos - y * sin, y: x * sin + y * cos }
}

/** Matriz que lleva del original (en el documento) al resultado. */
export function matrizDe(r: Rect, t: Libre): Matriz {
  const ux = girarVector(t.ex, 0, t.angulo), uy = girarVector(0, t.ey, t.angulo)
  let a = ux.x, b = ux.y, c = uy.x, d = uy.y
  const x0 = r.x + r.ancho / 2, y0 = r.y + r.alto / 2
  const exacta = Math.abs(Math.abs(t.ex) - 1) < 1e-9 && Math.abs(Math.abs(t.ey) - 1) < 1e-9 && t.angulo % 90 === 0
  if (exacta) [a, b, c, d] = [a, b, c, d].map((v) => Math.round(v) || 0)
  let e = t.cx - a * x0 - c * y0, f = t.cy - b * x0 - d * y0
  // Giros de 90° y volteos caen en píxeles enteros: no se emborronan.
  if (exacta) [e, f] = [Math.round(e), Math.round(f)]
  return [a, b, c, d, e, f]
}

/** Punto del resultado que corresponde a un tirador (o al centro con 0, 0). */
export function puntoDe(r: Rect, t: Libre, hx: number, hy: number): Punto {
  const v = girarVector((hx * r.ancho * t.ex) / 2, (hy * r.alto * t.ey) / 2, t.angulo)
  return { x: t.cx + v.x, y: t.cy + v.y }
}

/** Esquinas del original, en el orden del cuadrilátero. */
const ESQUINAS: readonly Tirador[] = [{ hx: -1, hy: -1 }, { hx: 1, hy: -1 }, { hx: 1, hy: 1 }, { hx: -1, hy: 1 }]
const indiceEsquina = (hx: number, hy: number) => ESQUINAS.findIndex((e) => e.hx === hx && e.hy === hy)

const distorsionado = (t: Libre) => !!t.esquinas?.some((p) => Math.abs(p.x) > 1e-9 || Math.abs(p.y) > 1e-9)

/** Las cuatro esquinas del resultado. */
export function cuadDe(r: Rect, t: Libre): Cuad {
  return ESQUINAS.map(({ hx, hy }, i) => {
    const o = t.esquinas?.[i] ?? { x: 0, y: 0 }
    const v = girarVector(((hx * r.ancho) / 2 + o.x) * t.ex, ((hy * r.alto) / 2 + o.y) * t.ey, t.angulo)
    return { x: t.cx + v.x, y: t.cy + v.y }
  }) as unknown as Cuad
}

export const cuadDeRect = (r: Rect): Cuad => [
  { x: r.x, y: r.y }, { x: r.x + r.ancho, y: r.y }, { x: r.x + r.ancho, y: r.y + r.alto }, { x: r.x, y: r.y + r.alto },
]

/** Punto del contorno deformado (o de su interior) en unidades de tirador. */
export function puntoMarco(r: Rect, t: Libre, hx: number, hy: number): Punto {
  if (!distorsionado(t)) return puntoDe(r, t, hx, hy)
  const [a, b, c, d] = cuadDe(r, t)
  const u = (hx + 1) / 2, v = (hy + 1) / 2
  const mezcla = (p: Punto, q: Punto, k: number) => ({ x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k })
  return mezcla(mezcla(a, b, u), mezcla(d, c, u), v)
}

export const puntoPivote = (r: Rect, t: Libre): Punto => puntoMarco(r, t, t.pivote?.x ?? 0, t.pivote?.y ?? 0)

/** Cómo remuestrear: con matriz si sigue siendo un paralelogramo; si no, con homografía. */
export function transformacionDe(r: Rect, t: Libre): { afin: Matriz } | { h: Homografia } | null {
  if (!distorsionado(t)) return { afin: matrizDe(r, t) }
  const q = cuadDe(r, t)
  if (!esConvexo(q)) return null
  const [a, b, c, d] = q
  if (Math.abs(a.x + c.x - b.x - d.x) < 1e-6 && Math.abs(a.y + c.y - b.y - d.y) < 1e-6) {
    const m = [(b.x - a.x) / r.ancho, (b.y - a.y) / r.ancho, (d.x - a.x) / r.alto, (d.y - a.y) / r.alto] as const
    return { afin: [m[0], m[1], m[2], m[3], a.x - m[0] * r.x - m[2] * r.y, a.y - m[1] * r.x - m[3] * r.y] }
  }
  const h = homografia(cuadDeRect(r), q)
  return h && { h }
}

const envolventeDePuntos = (q: readonly Punto[]): Rect => {
  const xs = q.map((p) => p.x), ys = q.map((p) => p.y)
  const x = Math.floor(Math.min(...xs) + 1e-6), y = Math.floor(Math.min(...ys) + 1e-6)
  return { x, y, ancho: Math.max(1, Math.ceil(Math.max(...xs) - 1e-6) - x), alto: Math.max(1, Math.ceil(Math.max(...ys) - 1e-6) - y) }
}

/** Rectángulo en píxeles enteros que envuelve el resultado. */
export const envolventeDe = (r: Rect, t: Libre): Rect => envolventeDePuntos(cuadDe(r, t))

export const envolventeH = (h: Homografia, r: Rect): Rect => envolventeDePuntos(cuadDeRect(r).map((p) => aplicarH(h, p)))

/**
 * Arrastra un tirador en modo sesgar, distorsionar o perspectiva. Devuelve `t` si el
 * resultado dejaría de ser convexo.
 */
export function arrastrarEsquinas(
  r: Rect, t: Libre, h: Tirador, p0: Punto, p: Punto, modo: 'sesgar' | 'distorsionar' | 'perspectiva',
): Libre {
  const v = girarVector(p.x - p0.x, p.y - p0.y, -t.angulo)
  const d = { x: v.x / t.ex, y: v.y / t.ey }
  const esquinas = ESQUINAS.map((_, i) => ({ ...(t.esquinas?.[i] ?? { x: 0, y: 0 }) }))
  const mover = (hx: number, hy: number, dx: number, dy: number) => {
    const e = esquinas[indiceEsquina(hx, hy)]
    e.x += dx
    e.y += dy
  }
  const horizontal = Math.abs(d.x) * r.alto >= Math.abs(d.y) * r.ancho
  if (h.hx && h.hy) {
    if (modo === 'distorsionar') mover(h.hx, h.hy, d.x, d.y)
    else if (horizontal) {
      mover(h.hx, h.hy, d.x, 0)
      if (modo === 'perspectiva') mover(-h.hx, h.hy, -d.x, 0)
    } else {
      mover(h.hx, h.hy, 0, d.y)
      if (modo === 'perspectiva') mover(h.hx, -h.hy, 0, -d.y)
    }
  } else {
    // Un lado arrastra sus dos esquinas; al sesgar, solo a lo largo de sí mismo.
    const dx = modo === 'sesgar' && h.hx ? 0 : d.x
    const dy = modo === 'sesgar' && h.hy ? 0 : d.y
    for (const s of [-1, 1]) mover(h.hx || s, h.hy || s, dx, dy)
  }
  const nuevo = { ...t, esquinas }
  return esConvexo(cuadDe(r, nuevo)) ? nuevo : t
}

/** Inversa: del documento a coordenadas del original, respecto a su centro. */
export function aLocal(t: Libre, p: Punto): Punto {
  const v = girarVector(p.x - t.cx, p.y - t.cy, -t.angulo)
  return { x: v.x / t.ex, y: v.y / t.ey }
}

export function agarreEn(r: Rect, t: Libre, p: Punto, tolerancia: number, conPivote = false): Agarre {
  let mejor: Tirador | null = null
  let distancia = tolerancia
  for (const h of TIRADORES_LIBRES) {
    const q = puntoMarco(r, t, h.hx, h.hy)
    const d = Math.hypot(p.x - q.x, p.y - q.y)
    if (d <= distancia) {
      mejor = h
      distancia = d
    }
  }
  if (mejor) return { tipo: 'tirador', ...mejor }
  const c = puntoPivote(r, t)
  // El punto de giro solo se agarra muy cerca: el resto del interior mueve.
  if (conPivote && Math.hypot(p.x - c.x, p.y - c.y) <= tolerancia * 0.75) return { tipo: 'pivote' }
  if (!distorsionado(t)) {
    const l = aLocal(t, p)
    return Math.abs(l.x) <= r.ancho / 2 && Math.abs(l.y) <= r.alto / 2 ? { tipo: 'mover' } : { tipo: 'girar' }
  }
  const q = cuadDe(r, t)
  const lados = q.map((a, i) => {
    const b = q[(i + 1) % 4]
    return Math.sign((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x))
  })
  return lados.every((s) => s >= 0) || lados.every((s) => s <= 0) ? { tipo: 'mover' } : { tipo: 'girar' }
}

/** Ninguna escala baja de 1 px ni supera los límites de un lienzo. */
export function limitar(r: Rect, t: Libre): Libre {
  const escala = (v: number, lado: number) => {
    const signo = v < 0 ? -1 : 1
    const n = Number.isFinite(v) ? Math.abs(v) : 1
    return signo * Math.min(LADO_TRANSFORMADO / lado, Math.max(1 / lado, n))
  }
  const posicion = (v: number) => Math.min(POSICION, Math.max(-POSICION, Number.isFinite(v) ? v : 0))
  let ex = escala(t.ex, r.ancho), ey = escala(t.ey, r.alto)
  const angulo = normalizarAngulo(Number.isFinite(t.angulo) ? t.angulo : 0)
  const rad = (angulo * Math.PI) / 180
  const cos = Math.abs(Math.cos(rad)), sin = Math.abs(Math.sin(rad))
  for (let i = 0; i < 4; i++) {
    const w = Math.abs(ex) * r.ancho, h = Math.abs(ey) * r.alto
    const ancho = w * cos + h * sin, alto = w * sin + h * cos
    const f = Math.min(1, LADO_TRANSFORMADO / ancho, LADO_TRANSFORMADO / alto, Math.sqrt(PIXELES_TRANSFORMADOS / (ancho * alto)))
    if (f >= 1) break
    ex *= f * 0.999
    ey *= f * 0.999
  }
  return { ...t, cx: posicion(t.cx), cy: posicion(t.cy), ex, ey, angulo }
}

/**
 * Arrastra un tirador desde `p0` hasta `p`. El punto fijo es el tirador opuesto
 * o, con `centro`, el punto de giro. Con `proporcion` las dos escalas cambian igual.
 */
export function arrastrarTirador(
  r: Rect, t: Libre, h: Tirador, p0: Punto, p: Punto, op: { proporcion: boolean; centro: boolean },
): Libre {
  // Punto fijo y tirador en unidades de tirador, sobre el marco sin distorsionar.
  const f = op.centro ? { x: t.pivote?.x ?? 0, y: t.pivote?.y ?? 0 } : { x: -h.hx, y: -h.hy }
  const fijo = puntoDe(r, t, f.x, f.y)
  const tirador = puntoDe(r, t, h.hx, h.hy)
  const d = girarVector(tirador.x + p.x - p0.x - fijo.x, tirador.y + p.y - p0.y - fijo.y, -t.angulo)
  const vx = h.hx && h.hx !== f.x ? ((h.hx - f.x) * r.ancho) / 2 : 0
  const vy = h.hy && h.hy !== f.y ? ((h.hy - f.y) * r.alto) / 2 : 0
  let ex = vx ? d.x / vx : t.ex
  let ey = vy ? d.y / vy : t.ey
  if (op.proporcion) {
    if (vx && vy) {
      // Proyección sobre la diagonal inicial: sigue al puntero sin saltos.
      const a = vx * t.ex, b = vy * t.ey
      const k = (d.x * a + d.y * b) / (a * a + b * b)
      ex = t.ex * k
      ey = t.ey * k
    } else if (vx) ey = t.ey * Math.abs(ex / t.ex)
    else if (vy) ex = t.ex * Math.abs(ey / t.ey)
  }
  const limitado = limitar(r, { ...t, ex, ey })
  const v = girarVector((f.x * r.ancho * limitado.ex) / 2, (f.y * r.alto * limitado.ey) / 2, t.angulo)
  const nuevo = { ...limitado, cx: fijo.x - v.x, cy: fijo.y - v.y }
  if (!distorsionado(t)) return nuevo
  // Con las esquinas distorsionadas, lo que no debe moverse es el marco real.
  const antes = puntoMarco(r, t, f.x, f.y), despues = puntoMarco(r, nuevo, f.x, f.y)
  return { ...nuevo, cx: nuevo.cx + antes.x - despues.x, cy: nuevo.cy + antes.y - despues.y }
}

/** Gira según el recorrido del puntero alrededor del punto de giro; con `ajustar`, de 15 en 15. */
export function girarLibre(t: Libre, p0: Punto, p: Punto, ajustar: boolean, pivote: Punto = { x: t.cx, y: t.cy }): Libre {
  const de = (q: Punto) => (Math.atan2(q.y - pivote.y, q.x - pivote.x) * 180) / Math.PI
  let angulo = t.angulo + de(p) - de(p0)
  angulo = ajustar ? Math.round(angulo / 15) * 15 : Math.round(angulo * 10) / 10
  const c = girarVector(t.cx - pivote.x, t.cy - pivote.y, angulo - t.angulo)
  return { ...t, cx: pivote.x + c.x, cy: pivote.y + c.y, angulo: normalizarAngulo(angulo) }
}

/** Mueve en píxeles enteros; con `eje`, solo en horizontal o vertical. */
export function moverLibre(t: Libre, p0: Punto, p: Punto, eje: boolean): Libre {
  let dx = Math.round(p.x - p0.x), dy = Math.round(p.y - p0.y)
  if (eje) {
    if (Math.abs(dx) > Math.abs(dy)) dy = 0
    else dx = 0
  }
  return { ...t, cx: t.cx + dx, cy: t.cy + dy }
}

/** Rectángulo envolvente del resultado. */
export const envolvente = (r: Rect, t: Libre): Rect => mapearRect(matrizDe(r, t), r)
