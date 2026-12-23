// Ojos rojos: localiza el rojo de la pupila cerca del clic y lo apaga. Puro.

export interface OpcionesOjos {
  /** 1–100: cuánto se extiende desde el rojo más claro. */
  pupila: number
  /** 1–100 */
  oscurecer: number
}

/** Cuánto de rojo de flash tiene un píxel: 0–1. */
export function rojez(r: number, g: number, b: number): number {
  if (r < 50) return 0
  const exceso = (r - Math.max(g, b)) / r
  return Math.min(1, Math.max(0, (exceso - 0.25) / 0.25))
}

/** Radio de búsqueda alrededor del clic, según el tamaño de pupila. */
export const radioDeOjo = (pupila: number) => Math.round(12 + pupila * 1.2)

/** Modifica `datos` y devuelve el rectángulo cambiado, o null si no hay rojo. */
export function corregirOjo(
  datos: Uint8ClampedArray, ancho: number, alto: number, x: number, y: number, o: OpcionesOjos, seleccion?: Uint8Array | null,
): { x: number; y: number; ancho: number; alto: number } | null {
  const radio = radioDeOjo(o.pupila)
  const x0 = Math.max(0, Math.floor(x - radio)), x1 = Math.min(ancho, Math.ceil(x + radio))
  const y0 = Math.max(0, Math.floor(y - radio)), y1 = Math.min(alto, Math.ceil(y + radio))
  const fuerza = (i: number) => (datos[i * 4 + 3] ? rojez(datos[i * 4], datos[i * 4 + 1], datos[i * 4 + 2]) : 0)
  // El rojo más cercano al clic.
  let semilla = -1, cerca = radio * radio
  for (let py = y0; py < y1; py++) {
    for (let px = x0; px < x1; px++) {
      const d = (px - x) ** 2 + (py - y) ** 2
      if (d < cerca && fuerza(py * ancho + px) >= 0.5) {
        cerca = d
        semilla = py * ancho + px
      }
    }
  }
  if (semilla < 0) return null
  const zona = new Map<number, number>([[semilla, 1]])
  const cola = [semilla]
  // Margen: píxeles de borde, menos rojos, que rodean a la mancha.
  const margen = 1 + Math.round(o.pupila / 34)
  while (cola.length) {
    const i = cola.pop()!
    const paso = zona.get(i)!
    const px = i % ancho, py = (i - px) / ancho
    for (const [nx, ny] of [[px - 1, py], [px + 1, py], [px, py - 1], [px, py + 1]]) {
      if (nx < x0 || ny < y0 || nx >= x1 || ny >= y1 || (nx - x) ** 2 + (ny - y) ** 2 > radio * radio) continue
      const j = ny * ancho + nx
      const valor = fuerza(j) >= 0.5 ? 1 : paso - 1 / (margen + 1)
      if (valor <= (zona.get(j) ?? 0) + 1e-9) continue
      zona.set(j, valor)
      cola.push(j)
    }
  }
  const nivel = 1 - (o.oscurecer / 100) * 0.85
  let ax = ancho, ay = alto, bx = 0, by = 0
  for (const [i, v] of zona) {
    // En el margen solo se apaga lo que tiene algo de rojo (no el iris ni el reflejo).
    const p = i * 4
    const tinte = Math.max(0, datos[p] - Math.max(datos[p + 1], datos[p + 2]))
    const a = v * Math.min(1, tinte / 40) * (seleccion ? seleccion[i] / 255 : 1)
    if (!a) continue
    const gris = ((datos[p + 1] + datos[p + 2]) / 2) * nivel
    for (let c = 0; c < 3; c++) datos[p + c] = datos[p + c] + (gris - datos[p + c]) * a
    const px = i % ancho, py = (i - px) / ancho
    ax = Math.min(ax, px)
    ay = Math.min(ay, py)
    bx = Math.max(bx, px + 1)
    by = Math.max(by, py + 1)
  }
  return bx > ax ? { x: ax, y: ay, ancho: bx - ax, alto: by - ay } : null
}
