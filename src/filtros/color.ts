// Utilidades de los ajustes de color: el alfa nunca cambia.

/** Aplica una tabla de 256 entradas a cada canal de color. */
export function porTablas(datos: Uint8ClampedArray, r: Uint8ClampedArray, g: Uint8ClampedArray, b: Uint8ClampedArray): Uint8ClampedArray {
  const salida = new Uint8ClampedArray(datos.length)
  for (let i = 0; i < datos.length; i += 4) {
    salida[i] = r[datos[i]]
    salida[i + 1] = g[datos[i + 1]]
    salida[i + 2] = b[datos[i + 2]]
    salida[i + 3] = datos[i + 3]
  }
  return salida
}

/** Mezcla cada píxel con su versión transformada según la intensidad (0–100). */
export function porPixel(
  datos: Uint8ClampedArray, intensidad: number,
  transformar: (r: number, g: number, b: number) => readonly [number, number, number],
): Uint8ClampedArray {
  const salida = new Uint8ClampedArray(datos)
  const k = intensidad / 100
  if (k <= 0) return salida
  for (let i = 0; i < datos.length; i += 4) {
    const r = datos[i], g = datos[i + 1], b = datos[i + 2]
    const [nr, ng, nb] = transformar(r, g, b)
    salida[i] = r + (nr - r) * k
    salida[i + 1] = g + (ng - g) * k
    salida[i + 2] = b + (nb - b) * k
  }
  return salida
}

/** Luminancia percibida (Rec. 709). */
export const luminancia = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b
