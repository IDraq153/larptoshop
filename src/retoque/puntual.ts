// Corrector puntual: elige cerca de la mancha una zona que encaje con su entorno.
// La mezcla la hace después el corrector (Poisson). Puro.

export interface Desfase { dx: number; dy: number }

/**
 * `datos` es RGBA y `forma` marca (>0) lo que hay que corregir, ambos de
 * ancho × alto. Devuelve desde dónde copiar, o null si no hay sitio.
 */
export function buscarZona(datos: Uint8ClampedArray, ancho: number, alto: number, forma: Uint8Array): Desfase | null {
  let x0 = ancho, y0 = alto, x1 = -1, y1 = -1
  const dentro: number[] = []
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      if (!forma[y * ancho + x]) continue
      dentro.push(y * ancho + x)
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
    }
  }
  if (!dentro.length) return null
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1
  const lado = Math.max(bw, bh)
  // El anillo de alrededor es lo que la zona elegida tiene que imitar.
  const banda = Math.max(2, Math.min(12, Math.round(lado / 6)))
  const anillo: number[] = []
  for (let y = Math.max(0, y0 - banda); y <= Math.min(alto - 1, y1 + banda); y++) {
    for (let x = Math.max(0, x0 - banda); x <= Math.min(ancho - 1, x1 + banda); x++) {
      const i = y * ancho + x
      if (forma[i] || !datos[i * 4 + 3]) continue
      const cerca = [[-banda, 0], [banda, 0], [0, -banda], [0, banda], [-banda >> 1, 0], [banda >> 1, 0], [0, -banda >> 1], [0, banda >> 1]]
        .some(([ox, oy]) => x + ox >= 0 && x + ox < ancho && y + oy >= 0 && y + oy < alto && forma[(y + oy) * ancho + x + ox] > 0)
      if (cerca) anillo.push(i)
    }
  }
  const salto = (n: number) => Math.max(1, Math.floor(n / 1500))
  const pasoAnillo = salto(anillo.length), pasoDentro = salto(dentro.length)

  let mejor: Desfase | null = null
  let puntos = Infinity
  for (const distancia of [1.15, 1.5, 2.1, 3]) {
    for (let a = 0; a < 16; a++) {
      const angulo = (a / 16) * Math.PI * 2
      const dx = Math.round(Math.cos(angulo) * (bw + banda) * distancia)
      const dy = Math.round(Math.sin(angulo) * (bh + banda) * distancia)
      if (x0 + dx < 0 || y0 + dy < 0 || x1 + dx >= ancho || y1 + dy >= alto) continue
      const d = dy * ancho + dx
      let vale = true
      // La zona de origen no puede pisar la mancha ni estar vacía.
      for (let k = 0; k < dentro.length && vale; k += pasoDentro) vale = !forma[dentro[k] + d] && datos[(dentro[k] + d) * 4 + 3] > 0
      if (!vale) continue
      let suma = 0, n = 0
      for (let k = 0; k < anillo.length; k += pasoAnillo) {
        const i = anillo[k], j = i + d
        const x = (i % ancho) + dx, y = ((i / ancho) | 0) + dy
        if (x < 0 || y < 0 || x >= ancho || y >= alto || forma[j] || !datos[j * 4 + 3]) continue
        for (let c = 0; c < 3; c++) suma += (datos[i * 4 + c] - datos[j * 4 + c]) ** 2
        n++
      }
      if (!n) continue
      // A igualdad, la más cercana.
      const nota = (suma / n) * (1 + distancia * 0.05)
      if (nota < puntos) {
        puntos = nota
        mejor = { dx, dy }
      }
    }
  }
  return mejor
}

/** La imagen desplazada: cada píxel toma el de (x + dx, y + dy); fuera, transparente. */
export function desplazarDatos(datos: Uint8ClampedArray, ancho: number, alto: number, { dx, dy }: Desfase): Uint8ClampedArray {
  const salida = new Uint8ClampedArray(datos.length)
  const x0 = Math.max(0, -dx), x1 = Math.min(ancho, ancho - dx)
  for (let y = Math.max(0, -dy); y < Math.min(alto, alto - dy); y++) {
    const desde = ((y + dy) * ancho + x0 + dx) * 4
    if (x1 > x0) salida.set(datos.subarray(desde, desde + (x1 - x0) * 4), (y * ancho + x0) * 4)
  }
  return salida
}
