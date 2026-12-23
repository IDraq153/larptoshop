// Trazados vectoriales: datos inmutables en coordenadas del documento y operaciones
// puras. Un trazado es una lista de subtrazados; cada uno, una cadena de anclas con
// dos tiradores (absolutos). Un tirador ausente coincide con su ancla.
import type { Punto, Rect } from '../nucleo/tipos.ts'

export interface Ancla {
  readonly x: number
  readonly y: number
  /** Tirador de entrada (del segmento anterior). */
  readonly ent?: Punto
  /** Tirador de salida (del segmento siguiente). */
  readonly sal?: Punto
  /** Los dos tiradores se mantienen alineados al mover uno. */
  readonly suave?: boolean
}

export type Operacion = 'unir' | 'restar' | 'intersecar' | 'excluir'
export const OPERACIONES: readonly Operacion[] = ['unir', 'restar', 'intersecar', 'excluir']

export interface Subtrazado {
  readonly anclas: readonly Ancla[]
  readonly cerrado: boolean
  /**
   * Con `op` empieza un componente nuevo que se combina así con lo anterior. Sin él
   * pertenece al componente anterior (regla par-impar: sirve para los huecos).
   */
  readonly op?: Operacion
}

export type Trazado = readonly Subtrazado[]
export type Segmento = readonly [Punto, Punto, Punto, Punto]

export const punto = (a: Punto): Punto => ({ x: a.x, y: a.y })
const mezcla = (a: Punto, b: Punto, t: number): Punto => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
export const distancia = (a: Punto, b: Punto) => Math.hypot(a.x - b.x, a.y - b.y)

/** Crea un ancla omitiendo los tiradores que no se separan de ella. */
export function ancla(p: Punto, ent?: Punto, sal?: Punto, suave?: boolean): Ancla {
  const lejos = (q?: Punto) => !!q && (Math.abs(q.x - p.x) > 1e-9 || Math.abs(q.y - p.y) > 1e-9)
  return { x: p.x, y: p.y, ...(lejos(ent) && { ent: punto(ent!) }), ...(lejos(sal) && { sal: punto(sal!) }), ...(suave && { suave: true }) }
}

export const entrada = (a: Ancla): Punto => a.ent ?? a
export const salida = (a: Ancla): Punto => a.sal ?? a

export function numeroDeSegmentos(s: Subtrazado): number {
  const n = s.anclas.length
  return n < 2 ? 0 : s.cerrado ? n : n - 1
}

export function segmento(s: Subtrazado, i: number): Segmento {
  const a = s.anclas[i], b = s.anclas[(i + 1) % s.anclas.length]
  return [punto(a), punto(salida(a)), punto(entrada(b)), punto(b)]
}

export const segmentos = (s: Subtrazado): Segmento[] => Array.from({ length: numeroDeSegmentos(s) }, (_, i) => segmento(s, i))

export function evaluar([a, b, c, d]: Segmento, t: number): Punto {
  const u = 1 - t
  const k0 = u * u * u, k1 = 3 * u * u * t, k2 = 3 * u * t * t, k3 = t * t * t
  return { x: k0 * a.x + k1 * b.x + k2 * c.x + k3 * d.x, y: k0 * a.y + k1 * b.y + k2 * c.y + k3 * d.y }
}

/** Divide en t (De Casteljau): las dos mitades dibujan exactamente la misma curva. */
export function dividirSegmento([a, b, c, d]: Segmento, t: number): [Segmento, Segmento] {
  const ab = mezcla(a, b, t), bc = mezcla(b, c, t), cd = mezcla(c, d, t)
  const abc = mezcla(ab, bc, t), bcd = mezcla(bc, cd, t)
  const m = mezcla(abc, bcd, t)
  return [[a, ab, abc, m], [m, bcd, cd, d]]
}

export const esRecta = ([a, b, c, d]: Segmento) => distancia(a, b) < 1e-9 && distancia(c, d) < 1e-9

/** Valores de t donde una coordenada de la curva alcanza un extremo. */
function extremos(a: number, b: number, c: number, d: number): number[] {
  // Derivada: 3(k2 t² + k1 t + k0).
  const k0 = b - a, k1 = 2 * (a - 2 * b + c), k2 = d - a + 3 * (b - c)
  if (Math.abs(k2) < 1e-12) return Math.abs(k1) < 1e-12 ? [] : [-k0 / k1]
  const disc = k1 * k1 - 4 * k2 * k0
  if (disc < 0) return []
  const r = Math.sqrt(disc)
  return [(-k1 + r) / (2 * k2), (-k1 - r) / (2 * k2)]
}

/** Rectángulo exacto (no el de los tiradores); null si no hay anclas. */
export function limites(trazado: Trazado): Rect | null {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  const anotar = (p: Punto) => {
    x0 = Math.min(x0, p.x)
    y0 = Math.min(y0, p.y)
    x1 = Math.max(x1, p.x)
    y1 = Math.max(y1, p.y)
  }
  for (const s of trazado) {
    s.anclas.forEach(anotar)
    for (const seg of segmentos(s)) {
      const [a, b, c, d] = seg
      for (const t of [...extremos(a.x, b.x, c.x, d.x), ...extremos(a.y, b.y, c.y, d.y)]) {
        if (t > 0 && t < 1) anotar(evaluar(seg, t))
      }
    }
  }
  return x1 < x0 ? null : { x: x0, y: y0, ancho: x1 - x0, alto: y1 - y0 }
}

export interface Cercano { sub: number; seg: number; t: number; punto: Punto; distancia: number }

function cercanoEnSegmento(seg: Segmento, p: Punto): { t: number; punto: Punto; distancia: number } {
  let mejor = 0, d = Infinity
  const pasos = 40
  for (let i = 0; i <= pasos; i++) {
    const di = distancia(evaluar(seg, i / pasos), p)
    if (di < d) {
      d = di
      mejor = i / pasos
    }
  }
  // Se afina por bisección alrededor de la mejor muestra.
  for (let paso = 1 / pasos / 2; paso > 1e-6; paso /= 2) {
    for (const t of [mejor - paso, mejor + paso]) {
      if (t < 0 || t > 1) continue
      const di = distancia(evaluar(seg, t), p)
      if (di < d) {
        d = di
        mejor = t
      }
    }
  }
  return { t: mejor, punto: evaluar(seg, mejor), distancia: d }
}

export function masCercano(trazado: Trazado, p: Punto): Cercano | null {
  let mejor: Cercano | null = null
  trazado.forEach((s, sub) => segmentos(s).forEach((seg, i) => {
    const c = cercanoEnSegmento(seg, p)
    if (!mejor || c.distancia < mejor.distancia) mejor = { sub, seg: i, ...c }
  }))
  return mejor
}

const cambiarSub = (t: Trazado, i: number, s: Subtrazado | null): Trazado => {
  if (s) return t.map((x, j) => (j === i ? s : x))
  // Al quitar el primero de un componente, el siguiente hereda la operación.
  const salida = [...t]
  const [fuera] = salida.splice(i, 1)
  if (fuera.op && salida[i] && !salida[i].op) salida[i] = { ...salida[i], op: fuera.op }
  return salida
}
export { cambiarSub as cambiarSubtrazado }

/** Añade un ancla sobre el segmento `seg` sin cambiar la forma. */
export function insertarAncla(trazado: Trazado, sub: number, seg: number, t: number): Trazado {
  const s = trazado[sub]
  const original = segmento(s, seg)
  const [p, q] = dividirSegmento(original, t)
  const j = (seg + 1) % s.anclas.length
  const anclas = [...s.anclas]
  if (esRecta(original)) {
    anclas.splice(seg + 1, 0, ancla(p[3]))
  } else {
    anclas[seg] = ancla(anclas[seg], anclas[seg].ent, p[1], anclas[seg].suave)
    anclas[j] = ancla(anclas[j], q[2], anclas[j].sal, anclas[j].suave)
    anclas.splice(seg + 1, 0, ancla(p[3], p[2], q[1], true))
  }
  return cambiarSub(trazado, sub, { ...s, anclas })
}

/** Quita un ancla uniendo sus vecinas; el subtrazado sin anclas desaparece. */
export function quitarAncla(trazado: Trazado, sub: number, i: number): Trazado {
  const s = trazado[sub]
  const anclas = s.anclas.filter((_, j) => j !== i)
  return cambiarSub(trazado, sub, anclas.length ? { ...s, anclas, cerrado: s.cerrado && anclas.length > 1 } : null)
}

export const clave = (sub: number, i: number) => `${sub}:${i}`

/** Borra anclas con sus segmentos (Selección directa): el subtrazado se abre o se parte. */
export function borrarAnclas(trazado: Trazado, claves: ReadonlySet<string>): Trazado {
  return trazado.flatMap((s, sub): Subtrazado[] => {
    const n = s.anclas.length
    const fuera = s.anclas.map((_, i) => claves.has(clave(sub, i)))
    if (!fuera.some(Boolean)) return [s]
    if (fuera.every(Boolean)) return []
    // En uno cerrado se empieza a contar justo después de un hueco.
    const inicio = s.cerrado ? (fuera.indexOf(true) + 1) % n : 0
    const trozos: Ancla[][] = [[]]
    for (let k = 0; k < n; k++) {
      const i = (inicio + k) % n
      if (fuera[i]) trozos.push([])
      else trozos[trozos.length - 1].push(s.anclas[i])
    }
    return trozos.filter((t) => t.length > 1).map((anclas, k) => ({ anclas, cerrado: false, ...(k === 0 && s.op && { op: s.op }) }))
  })
}

const vecinas = (s: Subtrazado, i: number): [Ancla | null, Ancla | null] => {
  const n = s.anclas.length
  const de = (j: number) => (s.cerrado ? s.anclas[(j + n) % n] : s.anclas[j]) ?? null
  return n < 2 ? [null, null] : [de(i - 1), de(i + 1)]
}

/** Tiradores alineados con la recta que une las vecinas, de un tercio de cada lado. */
function suavizada(s: Subtrazado, i: number): Ancla {
  const a = s.anclas[i]
  const [antes, despues] = vecinas(s, i)
  const desde = antes ?? a, hasta = despues ?? a
  const dx = hasta.x - desde.x, dy = hasta.y - desde.y
  const l = Math.hypot(dx, dy)
  if (!l) return ancla(a)
  const tirar = (v: Ancla | null, signo: number) =>
    v ? { x: a.x + (signo * dx * distancia(a, v)) / l / 3, y: a.y + (signo * dy * distancia(a, v)) / l / 3 } : undefined
  return ancla(a, tirar(antes, -1), tirar(despues, 1), true)
}

export function convertirEnEsquina(trazado: Trazado, sub: number, i: number): Trazado {
  const s = trazado[sub]
  return cambiarSub(trazado, sub, { ...s, anclas: s.anclas.map((a, j) => (j === i ? ancla(a) : a)) })
}

export function convertirEnSuave(trazado: Trazado, sub: number, i: number): Trazado {
  const s = trazado[sub]
  return cambiarSub(trazado, sub, { ...s, anclas: s.anclas.map((a, j) => (j === i ? suavizada(s, i) : a)) })
}

/** Pluma de curvatura: las anclas suaves recalculan sus tiradores según las vecinas. */
export function curvaturaAutomatica(s: Subtrazado): Subtrazado {
  return { ...s, anclas: s.anclas.map((a, i) => (a.suave ? suavizada(s, i) : ancla(a))) }
}

export type FnPunto = (p: Punto) => Punto

const transformarAncla = (a: Ancla, f: FnPunto): Ancla => ancla(f(a), a.ent && f(a.ent), a.sal && f(a.sal), a.suave)

export const transformar = (trazado: Trazado, f: FnPunto): Trazado =>
  trazado.map((s) => ({ ...s, anclas: s.anclas.map((a) => transformarAncla(a, f)) }))

export const desplazar = (trazado: Trazado, dx: number, dy: number): Trazado =>
  dx || dy ? transformar(trazado, (p) => ({ x: p.x + dx, y: p.y + dy })) : trazado

export function moverAnclas(trazado: Trazado, claves: ReadonlySet<string>, dx: number, dy: number): Trazado {
  if (!dx && !dy) return trazado
  const f = (p: Punto) => ({ x: p.x + dx, y: p.y + dy })
  return trazado.map((s, sub) => (s.anclas.some((_, i) => claves.has(clave(sub, i)))
    ? { ...s, anclas: s.anclas.map((a, i) => (claves.has(clave(sub, i)) ? transformarAncla(a, f) : a)) }
    : s))
}

/**
 * Coloca un tirador en `p`. En un ancla suave el opuesto gira para seguir alineado
 * (conservando su largo), salvo con `romper`, que la convierte en esquina.
 */
export function moverTirador(trazado: Trazado, sub: number, i: number, cual: 'ent' | 'sal', p: Punto, romper = false): Trazado {
  const s = trazado[sub]
  const a = s.anclas[i]
  const otro = cual === 'ent' ? 'sal' : 'ent'
  let opuesto = a[otro]
  const suave = !!a.suave && !romper
  if (suave && opuesto) {
    const l = distancia(a, opuesto), d = distancia(a, p)
    if (d) opuesto = { x: a.x - ((p.x - a.x) * l) / d, y: a.y - ((p.y - a.y) * l) / d }
  }
  const nueva = cual === 'ent' ? ancla(a, p, opuesto, suave) : ancla(a, opuesto, p, suave)
  return cambiarSub(trazado, sub, { ...s, anclas: s.anclas.map((x, j) => (j === i ? nueva : x)) })
}

/** Arrastrar un segmento: el punto en `t` sigue al puntero (las rectas mueven sus extremos). */
export function arrastrarSegmento(trazado: Trazado, sub: number, seg: number, t: number, dx: number, dy: number): Trazado {
  const s = trazado[sub]
  const j = (seg + 1) % s.anclas.length
  if (esRecta(segmento(s, seg))) return moverAnclas(trazado, new Set([clave(sub, seg), clave(sub, j)]), dx, dy)
  const [p0, p1, p2, p3] = segmento(s, seg)
  const u = Math.min(0.9, Math.max(0.1, t))
  const k1 = 3 * u * (1 - u) * (1 - u), k2 = 3 * u * u * (1 - u)
  // Reparto del movimiento entre los dos tiradores, mayor en el más cercano.
  const n = k1 * k1 + k2 * k2
  const c1 = { x: p1.x + (dx * k1) / n, y: p1.y + (dy * k1) / n }
  const c2 = { x: p2.x + (dx * k2) / n, y: p2.y + (dy * k2) / n }
  const anclas = [...s.anclas]
  anclas[seg] = ancla(p0, anclas[seg].ent, c1)
  anclas[j] = ancla(p3, c2, anclas[j].sal)
  return cambiarSub(trazado, sub, { ...s, anclas })
}

/** Índices de subtrazado de cada componente. */
export function componentes(trazado: Trazado): number[][] {
  const salida: number[][] = []
  trazado.forEach((s, i) => {
    if (s.op || !salida.length) salida.push([i])
    else salida[salida.length - 1].push(i)
  })
  return salida
}

/** Añade `nuevo` como componentes que se combinan con lo que ya había. */
export function combinar(base: Trazado, nuevo: Trazado, op: Operacion): Trazado {
  return [...base, ...nuevo.map((s, i) => (i === 0 ? { ...s, op } : s))]
}

export function invertirSubtrazado(s: Subtrazado): Subtrazado {
  return { ...s, anclas: [...s.anclas].reverse().map((a) => ancla(a, a.sal, a.ent, a.suave)) }
}

/** Polilínea que se aparta de la curva menos de `tolerancia` píxeles. */
export function aplanar(s: Subtrazado, tolerancia = 0.25): Punto[] {
  if (!s.anclas.length) return []
  const puntos: Punto[] = [punto(s.anclas[0])]
  for (const [a, b, c, d] of segmentos(s)) {
    // Cota de Wang para el número de tramos de una cúbica.
    const m = Math.max(
      Math.hypot(a.x - 2 * b.x + c.x, a.y - 2 * b.y + c.y),
      Math.hypot(b.x - 2 * c.x + d.x, b.y - 2 * c.y + d.y),
    )
    const n = Math.min(400, Math.max(1, Math.ceil(Math.sqrt((0.75 * m) / tolerancia))))
    for (let i = 1; i <= n; i++) puntos.push(evaluar([a, b, c, d], i / n))
  }
  return puntos
}

export const sinVacios = (t: Trazado): boolean => t.every((s) => s.anclas.length < 2)

/** Lee un trazado de una fuente no fiable; null si algo no es válido. */
export function leerTrazado(v: unknown, maxAnclas = 20000): Trazado | null {
  if (!Array.isArray(v) || v.length > 2000) return null
  let total = 0
  const leerPunto = (p: unknown): Punto | null => {
    const o = p as { x?: unknown; y?: unknown } | null
    const ok = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 1e7
    return typeof o === 'object' && o && ok(o.x) && ok(o.y) ? { x: o.x, y: o.y } : null
  }
  const salida: Subtrazado[] = []
  for (const s of v as Record<string, unknown>[]) {
    if (typeof s !== 'object' || !s || typeof s.cerrado !== 'boolean' || !Array.isArray(s.anclas)) return null
    if (s.op !== undefined && !OPERACIONES.includes(s.op as Operacion)) return null
    total += s.anclas.length
    if (!s.anclas.length || total > maxAnclas) return null
    const anclas: Ancla[] = []
    for (const a of s.anclas as Record<string, unknown>[]) {
      const p = leerPunto(a)
      const ent = a?.ent === undefined ? undefined : leerPunto(a.ent)
      const sal = a?.sal === undefined ? undefined : leerPunto(a.sal)
      if (!p || ent === null || sal === null) return null
      anclas.push(ancla(p, ent, sal, a.suave === true))
    }
    salida.push({ anclas, cerrado: s.cerrado, ...(s.op !== undefined && { op: s.op as Operacion }) })
  }
  return salida
}
