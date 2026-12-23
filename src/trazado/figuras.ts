// Generadores de formas: rectángulo, elipse, triángulo, polígono, estrella, línea y
// las formas personalizadas (dibujos propios sobre una rejilla de 100 × 100).
import { ancla, limites, transformar, type Ancla, type Subtrazado, type Trazado } from './modelo.ts'
import type { Punto, Rect } from '../nucleo/tipos.ts'

/** Longitud de tirador que aproxima un cuarto de círculo. */
export const KAPPA = 0.5522847498

export type Radios = readonly [number, number, number, number]

/** Los datos «vivos» de una forma: al cambiarlos se vuelve a generar su trazado. */
export type Figura =
  | { readonly tipo: 'rectangulo'; readonly caja: Rect; readonly radios: Radios }
  | { readonly tipo: 'elipse'; readonly caja: Rect }
  | { readonly tipo: 'triangulo'; readonly caja: Rect }
  | { readonly tipo: 'poligono'; readonly caja: Rect; readonly lados: number; readonly estrella: boolean; readonly interior: number }
  | { readonly tipo: 'linea'; readonly a: Punto; readonly b: Punto; readonly grosor: number; readonly inicio: boolean; readonly fin: boolean }
  | { readonly tipo: 'personalizada'; readonly caja: Rect; readonly forma: string }

const poligonal = (puntos: readonly Punto[]): Subtrazado => ({ anclas: puntos.map((p) => ancla(p)), cerrado: true })

export function rectanguloRedondeado({ x, y, ancho, alto }: Rect, radios: Radios): Subtrazado {
  // Como en CSS: si no caben, se reducen todos en la misma proporción.
  const [a, b, c, d] = radios.map((r) => Math.max(0, r))
  const f = Math.min(1, ancho / (a + b || 1), ancho / (d + c || 1), alto / (a + d || 1), alto / (b + c || 1))
  const x1 = x + ancho, y1 = y + alto
  const anclas: Ancla[] = []
  const esquina = (cx: number, cy: number, r: number, e: [number, number], s: [number, number]) => {
    if (!r) return anclas.push(ancla({ x: cx, y: cy }))
    const p = { x: cx + e[0] * r, y: cy + e[1] * r }, q = { x: cx + s[0] * r, y: cy + s[1] * r }
    const k = 1 - KAPPA
    anclas.push(ancla(p, undefined, { x: cx + e[0] * r * k, y: cy + e[1] * r * k }))
    anclas.push(ancla(q, { x: cx + s[0] * r * k, y: cy + s[1] * r * k }))
  }
  esquina(x, y, a * f, [0, 1], [1, 0])
  esquina(x1, y, b * f, [-1, 0], [0, 1])
  esquina(x1, y1, c * f, [0, -1], [-1, 0])
  esquina(x, y1, d * f, [1, 0], [0, -1])
  return { anclas, cerrado: true }
}

export function elipse({ x, y, ancho, alto }: Rect): Subtrazado {
  const rx = ancho / 2, ry = alto / 2, cx = x + rx, cy = y + ry, kx = rx * KAPPA, ky = ry * KAPPA
  const a = (px: number, py: number, dx: number, dy: number) => ancla({ x: px, y: py }, { x: px - dx, y: py - dy }, { x: px + dx, y: py + dy }, true)
  return { anclas: [a(cx, y, kx, 0), a(x + ancho, cy, 0, ky), a(cx, y + alto, -kx, 0), a(x, cy, 0, -ky)], cerrado: true }
}

export const triangulo = ({ x, y, ancho, alto }: Rect): Subtrazado =>
  poligonal([{ x: x + ancho / 2, y }, { x: x + ancho, y: y + alto }, { x, y: y + alto }])

/** Polígono o estrella que ocupa exactamente la caja. `interior` en % del radio. */
export function poligono(caja: Rect, lados: number, estrella = false, interior = 50): Subtrazado {
  const n = Math.min(100, Math.max(3, Math.round(lados)))
  const total = estrella ? n * 2 : n
  const puntos = Array.from({ length: total }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / total
    const r = estrella && i % 2 ? Math.min(99, Math.max(1, interior)) / 100 : 1
    return { x: Math.cos(a) * r, y: Math.sin(a) * r }
  })
  return ajustarACaja([poligonal(puntos)], caja)[0]
}

function ajustarACaja(t: Trazado, caja: Rect): Trazado {
  const r = limites(t)!
  return transformar(t, (p) => ({ x: caja.x + ((p.x - r.x) * caja.ancho) / (r.ancho || 1), y: caja.y + ((p.y - r.y) * caja.alto) / (r.alto || 1) }))
}

/** Línea como polígono relleno, con puntas de flecha (5 veces el grosor). */
export function linea(a: Punto, b: Punto, grosor: number, inicio = false, fin = false): Subtrazado {
  const l = Math.hypot(b.x - a.x, b.y - a.y) || 1
  const u = { x: (b.x - a.x) / l, y: (b.y - a.y) / l }, n = { x: -u.y, y: u.x }
  const g = Math.max(1, grosor) / 2
  const punta = Math.min(l / (inicio && fin ? 2 : 1), Math.max(8, grosor * 5))
  const ala = Math.max(4, grosor * 2.5)
  const en = (avance: number, lado: number) => ({ x: a.x + u.x * avance + n.x * lado, y: a.y + u.y * avance + n.y * lado })
  return poligonal([
    ...(inicio ? [en(0, 0), en(punta, -ala), en(punta, -g)] : [en(0, -g)]),
    ...(fin ? [en(l - punta, -g), en(l - punta, -ala), en(l, 0), en(l - punta, ala), en(l - punta, g)] : [en(l, -g), en(l, g)]),
    ...(inicio ? [en(punta, g), en(punta, ala)] : [en(0, g)]),
  ])
}

// ---- Formas personalizadas ----
/** «M» abre un subtrazado (hueco si cae dentro de otro), «L» recta, «C» curva, «Z» cierra. */
export function leerDibujo(d: string): Trazado {
  const fichas = d.match(/[MLCZ]|-?\d+(\.\d+)?/g) ?? []
  const salida: Subtrazado[] = []
  let anclas: Ancla[] = [], i = 0, orden = ''
  const numero = () => Number(fichas[i++])
  const par = () => ({ x: numero(), y: numero() })
  const cerrar = () => {
    if (anclas.length > 1) {
      // Si el último punto repite el primero, se funden.
      const a = anclas[0], z = anclas[anclas.length - 1]
      if (Math.hypot(a.x - z.x, a.y - z.y) < 0.01) anclas.splice(0, anclas.length, ancla(a, z.ent, a.sal), ...anclas.slice(1, -1))
      salida.push({ anclas, cerrado: true, ...(!salida.length && { op: 'unir' as const }) })
    }
    anclas = []
  }
  while (i < fichas.length) {
    if (/[MLCZ]/.test(fichas[i])) orden = fichas[i++]
    if (orden === 'Z') cerrar()
    else if (orden === 'M') {
      cerrar()
      anclas = [ancla(par())]
      orden = 'L'
    } else if (orden === 'L') anclas.push(ancla(par()))
    else {
      const c1 = par(), c2 = par(), p = par()
      const z = anclas[anclas.length - 1]
      anclas[anclas.length - 1] = ancla(z, z.ent, c1)
      anclas.push(ancla(p, c2))
    }
  }
  cerrar()
  return salida
}

const circulo = (cx: number, cy: number, r: number) => [elipse({ x: cx - r, y: cy - r, ancho: r * 2, alto: r * 2 })]

/** Engranaje de ocho dientes con su eje. */
function engranaje(): Trazado {
  const puntos: Punto[] = []
  for (let i = 0; i < 8; i++) {
    for (const [giro, r] of [[-0.3, 36], [-0.18, 50], [0.18, 50], [0.3, 36]]) {
      const a = ((i + giro) * Math.PI) / 4
      puntos.push({ x: 50 + Math.cos(a) * r, y: 50 + Math.sin(a) * r })
    }
  }
  return [{ ...poligonal(puntos), op: 'unir' }, ...circulo(50, 50, 16)]
}

function sol(): Trazado {
  const rayos = Array.from({ length: 8 }, (_, i): Subtrazado => {
    const a = (i * Math.PI) / 4
    const p = (r: number, g: number) => ({ x: 50 + Math.cos(a + g) * r, y: 50 + Math.sin(a + g) * r })
    return poligonal([p(32, -0.2), p(50, 0), p(32, 0.2)])
  })
  return [{ ...circulo(50, 50, 26)[0], op: 'unir' }, ...rayos]
}

const DIBUJOS: readonly [id: string, nombre: string, dibujo: string | (() => Trazado)][] = [
  ['flecha', 'Flecha derecha', 'M 0 34 L 55 34 L 55 10 L 100 50 L 55 90 L 55 66 L 0 66 Z'],
  ['flecha-izquierda', 'Flecha izquierda', 'M 100 34 L 45 34 L 45 10 L 0 50 L 45 90 L 45 66 L 100 66 Z'],
  ['flecha-arriba', 'Flecha arriba', 'M 34 100 L 34 45 L 10 45 L 50 0 L 90 45 L 66 45 L 66 100 Z'],
  ['flecha-abajo', 'Flecha abajo', 'M 34 0 L 34 55 L 10 55 L 50 100 L 90 55 L 66 55 L 66 0 Z'],
  ['flecha-doble', 'Flecha doble', 'M 0 50 L 28 18 L 28 36 L 72 36 L 72 18 L 100 50 L 72 82 L 72 64 L 28 64 L 28 82 Z'],
  ['angulo', 'Cheurón', 'M 0 0 L 55 0 L 100 50 L 55 100 L 0 100 L 45 50 Z'],
  ['corazon', 'Corazón', 'M 50 92 C 22 72 2 55 2 32 C 2 16 14 6 28 6 C 38 6 46 12 50 21 C 54 12 62 6 72 6 C 86 6 98 16 98 32 C 98 55 78 72 50 92 Z'],
  ['bocadillo', 'Bocadillo', 'M 50 4 C 78 4 100 20 100 42 C 100 64 78 80 50 80 C 45 80 40 79 35 78 L 12 96 L 19 72 C 7 65 0 54 0 42 C 0 20 22 4 50 4 Z'],
  ['bocadillo-recto', 'Bocadillo rectangular', 'M 0 0 L 100 0 L 100 72 L 44 72 L 20 98 L 24 72 L 0 72 Z'],
  ['verificacion', 'Marca de verificación', 'M 0 55 L 15 39 L 37 60 L 84 12 L 100 27 L 37 92 Z'],
  ['aspa', 'Aspa', 'M 0 17 L 17 0 L 50 33 L 83 0 L 100 17 L 67 50 L 100 83 L 83 100 L 50 67 L 17 100 L 0 83 L 33 50 Z'],
  ['mas', 'Signo más', 'M 36 0 L 64 0 L 64 36 L 100 36 L 100 64 L 64 64 L 64 100 L 36 100 L 36 64 L 0 64 L 0 36 L 36 36 Z'],
  ['engranaje', 'Engranaje', engranaje],
  ['rayo', 'Rayo', 'M 58 0 L 12 57 L 45 57 L 34 100 L 88 37 L 54 37 L 76 0 Z'],
  ['luna', 'Luna', 'M 62 0 C 34 2 12 24 12 52 C 12 80 34 100 62 100 C 72 100 81 98 88 93 C 60 90 40 74 40 50 C 40 26 60 10 88 7 C 81 2 72 0 62 0 Z'],
  ['gota', 'Gota', 'M 50 0 C 66 28 84 46 84 66 C 84 85 69 100 50 100 C 31 100 16 85 16 66 C 16 46 34 28 50 0 Z'],
  ['nube', 'Nube', 'M 22 80 C 10 80 0 71 0 60 C 0 50 8 42 18 41 C 19 27 31 16 45 16 C 55 16 63 21 68 29 C 71 28 73 28 76 28 C 89 28 98 38 98 49 C 98 50 98 50 98 51 C 99 55 100 58 100 62 C 100 72 91 80 80 80 Z'],
  ['ubicacion', 'Marcador de mapa', 'M 50 100 C 34 76 16 58 16 36 C 16 16 31 0 50 0 C 69 0 84 16 84 36 C 84 58 66 76 50 100 Z M 50 22 C 42 22 36 28 36 36 C 36 44 42 50 50 50 C 58 50 64 44 64 36 C 64 28 58 22 50 22 Z'],
  ['casa', 'Casa', 'M 50 0 L 100 45 L 86 45 L 86 100 L 61 100 L 61 66 L 39 66 L 39 100 L 14 100 L 14 45 L 0 45 Z'],
  ['rombo', 'Rombo', 'M 50 0 L 100 50 L 50 100 L 0 50 Z'],
  ['anillo', 'Anillo', () => [{ ...circulo(50, 50, 50)[0], op: 'unir' }, ...circulo(50, 50, 30)]],
  ['sol', 'Sol', sol],
  ['sobre', 'Sobre', 'M 0 15 L 100 15 L 100 85 L 0 85 Z M 8 23 L 50 56 L 92 23 L 92 33 L 50 66 L 8 33 Z'],
]

export const FORMAS_PERSONALIZADAS = DIBUJOS.map(([id, nombre]) => ({ id, nombre }))
export const esFormaPersonalizada = (id: unknown) => DIBUJOS.some((d) => d[0] === id)

export function dibujoDe(id: string): Trazado {
  const d = (DIBUJOS.find((x) => x[0] === id) ?? DIBUJOS[0])[2]
  return typeof d === 'string' ? leerDibujo(d) : d()
}

export function trazadoDeFigura(f: Figura): Trazado {
  if (f.tipo === 'linea') return [{ ...linea(f.a, f.b, f.grosor, f.inicio, f.fin), op: 'unir' }]
  if (f.tipo === 'personalizada') {
    // La rejilla de 100 × 100 se lleva a la caja (así se conservan los márgenes del dibujo).
    const r = limites(dibujoDe(f.forma))!
    return transformar(dibujoDe(f.forma), (p) => ({ x: f.caja.x + ((p.x - r.x) * f.caja.ancho) / r.ancho, y: f.caja.y + ((p.y - r.y) * f.caja.alto) / r.alto }))
  }
  const s = f.tipo === 'rectangulo' ? rectanguloRedondeado(f.caja, f.radios)
    : f.tipo === 'elipse' ? elipse(f.caja)
      : f.tipo === 'triangulo' ? triangulo(f.caja)
        : poligono(f.caja, f.lados, f.estrella, f.interior)
  return [{ ...s, op: 'unir' }]
}

/** La figura tras mover o escalar sin girar; null si la transformación ya no la describe. */
export function transformarFigura(f: Figura, [a, b, c, d, e, g]: readonly number[]): Figura | null {
  if (b || c || a <= 0 || d <= 0) return null
  const p = (q: Punto) => ({ x: a * q.x + e, y: d * q.y + g })
  if (f.tipo === 'linea') return { ...f, a: p(f.a), b: p(f.b) }
  const caja = { ...p(f.caja), ancho: f.caja.ancho * a, alto: f.caja.alto * d }
  return { ...f, caja }
}

/** Lee una figura de una fuente no fiable. */
export function leerFigura(v: unknown): Figura | null {
  const o = v as Record<string, any> | null
  const n = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= 1e7
  const p = (q: any): Punto | null => (q && n(q.x) && n(q.y) ? { x: q.x, y: q.y } : null)
  if (!o || typeof o !== 'object') return null
  if (o.tipo === 'linea') {
    const a = p(o.a), b = p(o.b)
    return a && b && n(o.grosor) && typeof o.inicio === 'boolean' && typeof o.fin === 'boolean'
      ? { tipo: 'linea', a, b, grosor: o.grosor, inicio: o.inicio, fin: o.fin } : null
  }
  const k = o.caja
  if (!k || !p(k) || !n(k.ancho) || !n(k.alto)) return null
  const caja = { x: k.x, y: k.y, ancho: k.ancho, alto: k.alto }
  if (o.tipo === 'elipse' || o.tipo === 'triangulo') return { tipo: o.tipo, caja }
  if (o.tipo === 'rectangulo') {
    return Array.isArray(o.radios) && o.radios.length === 4 && o.radios.every(n) ? { tipo: 'rectangulo', caja, radios: [o.radios[0], o.radios[1], o.radios[2], o.radios[3]] } : null
  }
  if (o.tipo === 'poligono') {
    return n(o.lados) && o.lados >= 3 && o.lados <= 100 && n(o.interior) && typeof o.estrella === 'boolean'
      ? { tipo: 'poligono', caja, lados: o.lados, estrella: o.estrella, interior: o.interior } : null
  }
  return o.tipo === 'personalizada' && esFormaPersonalizada(o.forma) ? { tipo: 'personalizada', caja, forma: o.forma } : null
}
