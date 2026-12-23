// Esponja: sube o baja la saturación. Puro.

export type ModoEsponja = 'saturar' | 'desaturar'

/**
 * Flujo 0–100. Con `natural` (la «Intensidad» de Photoshop) los colores ya
 * saturados cambian menos al saturar y los apagados menos al desaturar.
 */
export function esponjar(datos: Uint8ClampedArray, modo: ModoEsponja, flujo: number, natural: boolean): Uint8ClampedArray {
  const f = Math.min(100, Math.max(0, flujo)) / 100
  const salida = new Uint8ClampedArray(datos)
  for (let i = 0; i < datos.length; i += 4) {
    const r = datos[i], g = datos[i + 1], b = datos[i + 2]
    const max = Math.max(r, g, b)
    const sat = max ? (max - Math.min(r, g, b)) / max : 0
    const peso = natural ? (modo === 'saturar' ? 1 - sat : 0.35 + sat * 0.65) : 1
    const factor = modo === 'saturar' ? 1 + f * peso : 1 - f * peso
    const gris = 0.299 * r + 0.587 * g + 0.114 * b
    for (let c = i; c < i + 3; c++) salida[c] = gris + (datos[c] - gris) * factor
  }
  return salida
}
