import { porPixel } from './color.ts'
import type { Filtro } from './tipos.ts'

/** Gira el tono y escala la saturación en el espacio HSL, sin tocar la luminosidad. */
function ajustar(r: number, g: number, b: number, giro: number, saturacion: number): [number, number, number] {
  const max = Math.max(r, g, b), min = Math.min(r, g, b)
  const c = max - min
  if (c === 0) return [r, g, b]
  const l = (max + min) / 2
  let h = max === r ? (g - b) / c : max === g ? (b - r) / c + 2 : (r - g) / c + 4
  h = (((h + giro / 60) % 6) + 6) % 6
  // Croma máximo posible a esta luminosidad.
  const tope = 255 - Math.abs(2 * l - 255)
  const croma = Math.min(tope, c * (1 + saturacion / 100))
  const x = croma * (1 - Math.abs((h % 2) - 1))
  const [a, m, z] = h < 1 ? [croma, x, 0] : h < 2 ? [x, croma, 0] : h < 3 ? [0, croma, x]
    : h < 4 ? [0, x, croma] : h < 5 ? [x, 0, croma] : [croma, 0, x]
  const base = l - croma / 2
  return [a + base, m + base, z + base]
}

const filtro: Filtro = {
  id: 'tono-saturacion',
  nombre: 'Tono y saturación',
  menu: 'Ajustes',
  orden: 2,
  parametros: [
    { tipo: 'numero', clave: 'tono', etiqueta: 'Tono', min: -180, max: 180, sufijo: '°', porDefecto: 0 },
    { tipo: 'numero', clave: 'saturacion', etiqueta: 'Saturación', min: -100, max: 100, porDefecto: 0 },
  ],
  neutro: (p) => !p.tono && !p.saturacion,
  aplicar(datos, _ancho, _alto, p) {
    const tono = p.tono as number, saturacion = p.saturacion as number
    if (!tono && !saturacion) return new Uint8ClampedArray(datos)
    return porPixel(datos, 100, (r, g, b) => ajustar(r, g, b, tono, saturacion))
  },
}

export default filtro
