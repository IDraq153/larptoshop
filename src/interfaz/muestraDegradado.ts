import { colorReal, type Degradado } from '../nucleo/degradado.ts'
import { hexARgb } from '../nucleo/color.ts'
import { tabla, TRAMOS } from '../nucleo/degradado.ts'

/** El degradado como fondo CSS, sobre el tablero de transparencia. */
export function fondoDegradado(d: Degradado, frontal: string, fondo: string): string {
  const lut = tabla(d, frontal, fondo)
  // Antes y después de cada parada, para que dos en el mismo sitio den un corte seco.
  const posiciones = [...new Set([...d.colores, ...d.opacidades].flatMap((p) => [p.pos - 0.001, p.pos, p.pos + 0.001]).concat(0, 1))]
    .filter((p) => p >= 0 && p <= 1).sort((a, b) => a - b)
  const paradas = posiciones.map((pos) => {
    const i = Math.round(pos * (TRAMOS - 1)) * 4
    return `rgba(${Math.round(lut[i])},${Math.round(lut[i + 1])},${Math.round(lut[i + 2])},${(lut[i + 3] / 255).toFixed(3)}) ${(pos * 100).toFixed(1)}%`
  })
  return `linear-gradient(to right, ${paradas.join(', ')}), repeating-conic-gradient(#ccc 0 25%, #fff 0 50%) 0 0 / 8px 8px`
}

export const rgbDe = (color: string, frontal: string, fondo: string) => `rgb(${hexARgb(colorReal(color, frontal, fondo)).join(',')})`
