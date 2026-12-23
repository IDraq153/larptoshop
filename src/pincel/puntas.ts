// Puntas de pincel generadas por código. Puro: cada punta es un mapa de alfa.

export type Forma = 'redonda' | 'cuadrada' | 'tiza' | 'carboncillo' | 'salpicadura' | 'textura' | 'cerdas' | 'granulado' | 'hoja'

export interface Punta { ancho: number; alto: number; alfa: Uint8Array }

export interface AjustesPunta {
  forma: Forma
  dureza: number
  /** Porcentaje del tamaño entre dos sellos. */
  espaciado: number
  /** Grados. */
  angulo: number
  /** 100 es circular; menos, aplastada. */
  redondez: number
  /** Desplazamiento aleatorio, en porcentaje del tamaño. */
  dispersion: number
}

export interface Preajuste extends AjustesPunta { id: string; nombre: string }

const p = (id: string, nombre: string, forma: Forma, dureza: number, espaciado: number, angulo = 0, redondez = 100, dispersion = 0): Preajuste =>
  ({ id, nombre, forma, dureza, espaciado, angulo, redondez, dispersion })

export const PREAJUSTES: readonly Preajuste[] = [
  p('dura', 'Redonda dura', 'redonda', 100, 8),
  p('suave', 'Redonda suave', 'redonda', 0, 8),
  // La que traía el editor: entre dura y suave.
  p('normal', 'Redonda normal', 'redonda', 80, 8),
  p('plana', 'Plana', 'cuadrada', 100, 6, 0, 30),
  p('caligrafica', 'Caligráfica', 'redonda', 100, 5, 45, 18),
  p('tiza', 'Tiza', 'tiza', 100, 12),
  p('carboncillo', 'Carboncillo', 'carboncillo', 100, 8, 30, 60),
  p('salpicadura', 'Salpicadura', 'salpicadura', 100, 45, 0, 100, 40),
  p('textura', 'Textura', 'textura', 60, 15),
  p('cerdas', 'Cerdas secas', 'cerdas', 100, 4),
  p('granulado', 'Aerógrafo granulado', 'granulado', 0, 20, 0, 100, 10),
  p('hojas', 'Hojas sueltas', 'hoja', 100, 70, 0, 100, 120),
]

export const preajuste = (id: string): Preajuste => PREAJUSTES.find((x) => x.id === id) ?? PREAJUSTES[2]

/** Ruido repetible en [0, 1) para una celda. */
export function ruido(x: number, y: number, semilla = 0): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(semilla + 1, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1103515245)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** Generador pseudoaleatorio pequeño (mulberry32). */
export function azar(semilla: number): () => number {
  let a = semilla >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const limitar = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)

/**
 * Crea la punta. Con `binaria` (lápiz) no hay suavizado: cada píxel entra o no.
 * El lado es siempre el tamaño redondeado hacia arriba más dos de margen.
 */
export function crearPunta(tamano: number, a: Pick<AjustesPunta, 'forma' | 'dureza' | 'angulo' | 'redondez'>, binaria = false): Punta {
  const lado = Math.ceil(tamano) + (binaria ? 0 : 2)
  const alfa = new Uint8Array(lado * lado)
  const centro = lado / 2
  const radio = Math.max(0.5, tamano / 2)
  const dureza = binaria ? 1 : limitar(a.dureza / 100)
  const redondez = Math.max(0.05, a.redondez / 100)
  const rad = (a.angulo * Math.PI) / 180
  const cos = Math.cos(rad), sen = Math.sin(rad)
  // Manchas de la salpicadura y de la hoja, fijas para cada forma.
  const gota = azar(7)
  const manchas = a.forma === 'salpicadura'
    ? Array.from({ length: 34 }, () => {
      const r = Math.sqrt(gota()) * 0.85, t = gota() * Math.PI * 2
      return { x: Math.cos(t) * r, y: Math.sin(t) * r, r: 0.03 + gota() * gota() * 0.17 }
    })
    : []
  const grano = Math.max(1, tamano / 24)

  for (let y = 0; y < lado; y++) {
    for (let x = 0; x < lado; x++) {
      const dx = x + 0.5 - centro, dy = y + 0.5 - centro
      const u = cos * dx + sen * dy
      const v = (cos * dy - sen * dx) / redondez
      const d = a.forma === 'cuadrada' ? Math.max(Math.abs(u), Math.abs(v)) : Math.hypot(u, v)
      let c: number
      if (binaria) c = d <= radio ? 1 : 0
      else {
        // Borde con medio píxel de suavizado y, por debajo de la dureza, difuminado lineal.
        const borde = limitar((radio - d) * redondez + 0.5)
        c = dureza >= 1 || d <= radio * dureza ? borde : limitar((radio - d) / (radio * (1 - dureza)))
      }
      if (c > 0) {
        const gx = Math.floor(u / grano), gy = Math.floor(v / grano)
        if (a.forma === 'tiza') c *= ruido(gx, gy, 1) > 0.42 ? 1 : 0.08
        else if (a.forma === 'carboncillo') c *= limitar(ruido(Math.floor(u / (grano * 4)), gy, 2) * 1.6 - 0.25)
        else if (a.forma === 'textura') c *= 0.25 + 0.75 * ruido(Math.floor(u / (grano * 2.5)), Math.floor(v / (grano * 2.5)), 3)
        else if (a.forma === 'cerdas') c *= ruido(0, gy, 4) > 0.45 ? 0.6 + 0.4 * ruido(gx, gy, 5) : 0
        else if (a.forma === 'granulado') c *= ruido(gx, gy, 6) > 0.7 ? 1 : 0
        else if (a.forma === 'salpicadura') {
          c = 0
          for (const m of manchas) c = Math.max(c, limitar((m.r * radio - Math.hypot(u - m.x * radio, v - m.y * radio)) + 0.5))
        } else if (a.forma === 'hoja') {
          // Intersección de dos círculos: forma de almendra.
          const s = radio * 0.75
          c = limitar(radio * 1.25 - Math.hypot(u, v - s) + 0.5) * limitar(radio * 1.25 - Math.hypot(u, v + s) + 0.5)
        }
      }
      alfa[y * lado + x] = binaria ? (c >= 0.5 ? 255 : 0) : Math.round(c * 255)
    }
  }
  return { ancho: lado, alto: lado, alfa }
}

/**
 * Cobertura con techo (opacidad por presión): cada sello acerca el valor al techo
 * según el flujo y nunca lo pasa ni lo reduce.
 */
export function acumularConTope(
  cubierta: Uint8ClampedArray | Uint8Array, ancho: number, alto: number, punta: Punta, x0: number, y0: number, flujo: number, tope: number,
): void {
  const maximo = tope * 255
  for (let y = Math.max(0, -y0); y < punta.alto && y0 + y < alto; y++) {
    for (let x = Math.max(0, -x0); x < punta.ancho && x0 + x < ancho; x++) {
      const i = (y0 + y) * ancho + x0 + x
      const c = cubierta[i]
      if (c < maximo) cubierta[i] = c + (maximo - c) * flujo * (punta.alfa[y * punta.ancho + x] / 255)
    }
  }
}

/** Punto del trazo suavizado: con 0 es el del puntero; cuanto más, más se rezaga. */
export function suavizarPunto(anterior: { x: number; y: number }, puntero: { x: number; y: number }, suavizado: number) {
  const k = 1 - limitar(suavizado / 100) * 0.92
  return { x: anterior.x + (puntero.x - anterior.x) * k, y: anterior.y + (puntero.y - anterior.y) * k }
}
