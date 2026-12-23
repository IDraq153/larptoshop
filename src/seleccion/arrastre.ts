// Rectángulo de una selección por arrastre según el estilo. Función pura.
import type { Punto, Rect } from '../nucleo/tipos.ts'

export type EstiloSeleccion = 'normal' | 'proporcion' | 'tamano'

export interface OpcionesArrastre {
  estilo: EstiloSeleccion
  ancho: number
  alto: number
  cuadrado: boolean
  centro: boolean
}

export function rectDeSeleccion(inicio: Punto, fin: Punto, op: OpcionesArrastre): Rect {
  if (op.estilo === 'tamano') {
    const x = op.centro ? fin.x - op.ancho / 2 : fin.x, y = op.centro ? fin.y - op.alto / 2 : fin.y
    return { x: Math.round(x), y: Math.round(y), ancho: op.ancho, alto: op.alto }
  }
  let dx = fin.x - inicio.x, dy = fin.y - inicio.y
  const razon = op.estilo === 'proporcion' ? op.ancho / op.alto : op.cuadrado ? 1 : null
  if (razon) {
    const ancho = Math.max(Math.abs(dx), Math.abs(dy) * razon)
    dx = Math.sign(dx || 1) * ancho
    dy = (Math.sign(dy || 1) * ancho) / razon
  }
  if (op.centro) return { x: Math.round(inicio.x - Math.abs(dx)), y: Math.round(inicio.y - Math.abs(dy)), ancho: Math.round(2 * Math.abs(dx)), alto: Math.round(2 * Math.abs(dy)) }
  return {
    x: Math.round(Math.min(inicio.x, inicio.x + dx)), y: Math.round(Math.min(inicio.y, inicio.y + dy)),
    ancho: Math.round(Math.abs(dx)), alto: Math.round(Math.abs(dy)),
  }
}
