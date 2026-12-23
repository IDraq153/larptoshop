export type PuntoCurva = readonly [entrada: number, salida: number]

/**
 * Tabla de 256 valores a partir de puntos ordenados por entrada, con spline
 * cúbica monótona (Fritsch–Carlson): entre dos puntos nunca se sale de su rango.
 * Fuera de los extremos la curva es plana.
 */
export function tablaDeCurva(puntos: readonly PuntoCurva[]): Uint8ClampedArray {
  const p = [...puntos].sort((a, b) => a[0] - b[0])
  const n = p.length
  const tabla = new Uint8ClampedArray(256)
  if (n === 0) {
    for (let v = 0; v < 256; v++) tabla[v] = v
    return tabla
  }
  const pendiente: number[] = []
  for (let i = 0; i < n - 1; i++) pendiente.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0] || 1))
  const tangente = p.map((_, i) => {
    if (i === 0) return pendiente[0] ?? 0
    if (i === n - 1) return pendiente[n - 2]
    // En un máximo, mínimo o tramo plano la tangente es cero.
    return pendiente[i - 1] * pendiente[i] <= 0 ? 0 : (pendiente[i - 1] + pendiente[i]) / 2
  })
  for (let i = 0; i < n - 1; i++) {
    if (pendiente[i] === 0) {
      tangente[i] = tangente[i + 1] = 0
      continue
    }
    const a = tangente[i] / pendiente[i], b = tangente[i + 1] / pendiente[i]
    const s = a * a + b * b
    if (s > 9) {
      const t = 3 / Math.sqrt(s)
      tangente[i] = t * a * pendiente[i]
      tangente[i + 1] = t * b * pendiente[i]
    }
  }
  let i = 0
  for (let v = 0; v < 256; v++) {
    if (v <= p[0][0]) tabla[v] = p[0][1]
    else if (v >= p[n - 1][0]) tabla[v] = p[n - 1][1]
    else {
      while (v > p[i + 1][0]) i++
      const h = p[i + 1][0] - p[i][0]
      const t = (v - p[i][0]) / h
      const t2 = t * t, t3 = t2 * t
      tabla[v] =
        (2 * t3 - 3 * t2 + 1) * p[i][1] + (t3 - 2 * t2 + t) * h * tangente[i] +
        (-2 * t3 + 3 * t2) * p[i + 1][1] + (t3 - t2) * h * tangente[i + 1]
    }
  }
  return tabla
}
