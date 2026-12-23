// Ajuste magnético, alineación y distribución. Funciones puras sobre rectángulos.
import type { Punto, Rect } from '../nucleo/tipos.ts'

export interface Objetivos { x: readonly number[]; y: readonly number[] }

/** Líneas a las que se puede pegar algo: bordes y centro de cada rectángulo. */
export function objetivosDe(rects: readonly Rect[], guias: Objetivos = { x: [], y: [] }): Objetivos {
  return {
    x: [...guias.x, ...rects.flatMap((r) => [r.x, r.x + r.ancho / 2, r.x + r.ancho])],
    y: [...guias.y, ...rects.flatMap((r) => [r.y, r.y + r.alto / 2, r.y + r.alto])],
  }
}

function mejorEn(candidatos: readonly number[], objetivos: readonly number[], tolerancia: number) {
  let delta = 0, distancia = Infinity, linea: number | null = null
  for (const c of candidatos) {
    for (const o of objetivos) {
      const d = Math.abs(o - c)
      if (d <= tolerancia && d < distancia) {
        distancia = d
        delta = o - c
        linea = o
      }
    }
  }
  return { delta, linea }
}

/** Corrección que pega un borde o el centro de `r` al objetivo más cercano en cada eje. */
export function ajustarRect(r: Rect, objetivos: Objetivos, tolerancia: number) {
  const x = mejorEn([r.x, r.x + r.ancho / 2, r.x + r.ancho], objetivos.x, tolerancia)
  const y = mejorEn([r.y, r.y + r.alto / 2, r.y + r.alto], objetivos.y, tolerancia)
  return { dx: x.delta, dy: y.delta, lineaX: x.linea, lineaY: y.linea }
}

export function ajustarAPunto(p: Punto, objetivos: Objetivos, tolerancia: number): Punto {
  const x = mejorEn([p.x], objetivos.x, tolerancia), y = mejorEn([p.y], objetivos.y, tolerancia)
  return { x: p.x + x.delta, y: p.y + y.delta }
}

export type Alineacion = 'izquierda' | 'centroH' | 'derecha' | 'arriba' | 'centroV' | 'abajo'

/** Desplazamiento de cada rectángulo para alinearlo con `marco`. */
export function alinear(rects: readonly Rect[], marco: Rect, como: Alineacion): Punto[] {
  return rects.map((r) => ({
    x: Math.round(como === 'izquierda' ? marco.x - r.x : como === 'derecha' ? marco.x + marco.ancho - r.x - r.ancho
      : como === 'centroH' ? marco.x + marco.ancho / 2 - r.x - r.ancho / 2 : 0),
    y: Math.round(como === 'arriba' ? marco.y - r.y : como === 'abajo' ? marco.y + marco.alto - r.y - r.alto
      : como === 'centroV' ? marco.y + marco.alto / 2 - r.y - r.alto / 2 : 0),
  }))
}

/** Reparte los centros por igual entre el primero y el último (como Photoshop). */
export function distribuir(rects: readonly Rect[], eje: 'h' | 'v'): Punto[] {
  const centro = (r: Rect) => (eje === 'h' ? r.x + r.ancho / 2 : r.y + r.alto / 2)
  const orden = rects.map((_, i) => i).sort((a, b) => centro(rects[a]) - centro(rects[b]))
  const salida = rects.map(() => ({ x: 0, y: 0 }))
  if (rects.length < 3) return salida
  const primero = centro(rects[orden[0]]), paso = (centro(rects[orden[orden.length - 1]]) - primero) / (rects.length - 1)
  orden.forEach((i, k) => {
    const d = Math.round(primero + paso * k - centro(rects[i]))
    salida[i] = eje === 'h' ? { x: d, y: 0 } : { x: 0, y: d }
  })
  return salida
}
