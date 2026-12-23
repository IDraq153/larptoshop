// Curvas de sobreexponer (aclarar) y subexponer (oscurecer) por rango tonal.
export type ModoExposicion = 'aclarar' | 'oscurecer'
export type Rango = 'sombras' | 'medios' | 'luces'

/** Nuevo valor de un canal (0–255). La exposición va de 0 a 100. */
export function curvaExposicion(v: number, modo: ModoExposicion, rango: Rango, exposicion: number): number {
  const e = Math.min(100, Math.max(0, exposicion)) / 100
  const x = v / 255
  let y: number
  if (modo === 'aclarar') {
    if (rango === 'sombras') y = x + (e / 3) * (1 - x) ** 2
    else if (rango === 'medios') y = x ** (1 / (1 + e))
    else y = x * (1 + e / 3)
  } else {
    if (rango === 'sombras') y = x <= e / 3 ? 0 : (x - e / 3) / (1 - e / 3)
    else if (rango === 'medios') y = x ** (1 + e)
    else y = x - (e / 3) * x * x
  }
  return Math.round(Math.min(1, Math.max(0, y)) * 255)
}

export function tablaExposicion(modo: ModoExposicion, rango: Rango, exposicion: number): Uint8ClampedArray {
  return Uint8ClampedArray.from({ length: 256 }, (_, v) => curvaExposicion(v, modo, rango, exposicion))
}
