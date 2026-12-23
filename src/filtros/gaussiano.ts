// Desenfoque gaussiano separable sobre color premultiplicado (16 bits).
// Con sigma pequeña usa el núcleo exacto; con sigma grande, tres cajas sucesivas.

/** Radios de las tres cajas que aproximan una gaussiana (Kovesi). */
function radiosDeCajas(sigma: number): number[] {
  const n = 3
  const ideal = Math.sqrt((12 * sigma * sigma) / n + 1)
  let w = Math.floor(ideal)
  if (w % 2 === 0) w--
  const m = Math.round((12 * sigma * sigma - n * w * w - 4 * n * w - 3 * n) / (-4 * w - 4))
  return Array.from({ length: n }, (_, i) => ((i < m ? w : w + 2) - 1) / 2)
}

/** Una pasada de caja; en los bordes repite el último píxel. */
function cajaHorizontal(e: Uint16Array, s: Uint16Array, ancho: number, alto: number, r: number): void {
  const lado = 2 * r + 1
  for (let y = 0; y < alto; y++) {
    const base = y * ancho * 4
    for (let c = 0; c < 4; c++) {
      const o = base + c
      let suma = e[o] * (r + 1)
      for (let x = 1; x <= r; x++) suma += e[o + Math.min(x, ancho - 1) * 4]
      for (let x = 0; x < ancho; x++) {
        s[o + x * 4] = (suma / lado + 0.5) | 0
        suma += e[o + Math.min(x + r + 1, ancho - 1) * 4] - e[o + Math.max(x - r, 0) * 4]
      }
    }
  }
}

/** Igual en vertical, recorriendo por filas para aprovechar la caché. */
function cajaVertical(e: Uint16Array, s: Uint16Array, ancho: number, alto: number, r: number): void {
  const lado = 2 * r + 1
  const fila = ancho * 4
  const sumas = new Float64Array(fila)
  for (let y = -r; y <= r; y++) {
    const o = Math.min(Math.max(y, 0), alto - 1) * fila
    for (let i = 0; i < fila; i++) sumas[i] += e[o + i]
  }
  for (let y = 0; y < alto; y++) {
    const destino = y * fila
    const entra = Math.min(y + r + 1, alto - 1) * fila
    const sale = Math.max(y - r, 0) * fila
    for (let i = 0; i < fila; i++) {
      s[destino + i] = (sumas[i] / lado + 0.5) | 0
      sumas[i] += e[entra + i] - e[sale + i]
    }
  }
}

function nucleo(sigma: number): Float64Array {
  const r = Math.ceil(sigma * 3)
  const k = new Float64Array(2 * r + 1)
  let total = 0
  for (let i = -r; i <= r; i++) total += k[i + r] = Math.exp(-(i * i) / (2 * sigma * sigma))
  return k.map((v) => v / total)
}

/** `paso` es la distancia entre vecinos; `largo`, cuántos hay en la línea. */
function convolucionar(e: Uint16Array, s: Uint16Array, ancho: number, alto: number, k: Float64Array, vertical: boolean): void {
  const r = (k.length - 1) / 2
  const largo = vertical ? alto : ancho
  const paso = vertical ? ancho * 4 : 4
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      const o = (y * ancho + x) * 4
      const pos = vertical ? y : x
      for (let c = 0; c < 4; c++) {
        let suma = 0
        for (let j = -r; j <= r; j++) {
          const q = Math.min(largo - 1, Math.max(0, pos + j))
          suma += e[o + c + (q - pos) * paso] * k[j + r]
        }
        s[o + c] = (suma + 0.5) | 0
      }
    }
  }
}

export function desenfoqueGaussiano(datos: Uint8ClampedArray, ancho: number, alto: number, sigma: number): Uint8ClampedArray {
  if (sigma <= 0) return new Uint8ClampedArray(datos)
  let a = new Uint16Array(datos.length)
  let b = new Uint16Array(datos.length)
  for (let i = 0; i < datos.length; i += 4) {
    const alfa = datos[i + 3]
    a[i] = datos[i] * alfa
    a[i + 1] = datos[i + 1] * alfa
    a[i + 2] = datos[i + 2] * alfa
    a[i + 3] = alfa * 255
  }
  if (sigma < 2) {
    const k = nucleo(sigma)
    convolucionar(a, b, ancho, alto, k, false)
    convolucionar(b, a, ancho, alto, k, true)
  } else {
    for (const r of radiosDeCajas(sigma)) {
      cajaHorizontal(a, b, ancho, alto, r)
      cajaVertical(b, a, ancho, alto, r)
    }
  }
  const salida = new Uint8ClampedArray(datos.length)
  for (let i = 0; i < a.length; i += 4) {
    const pa = a[i + 3]
    if (!pa) continue
    const f = 255 / pa
    salida[i] = a[i] * f
    salida[i + 1] = a[i + 1] * f
    salida[i + 2] = a[i + 2] * f
    salida[i + 3] = pa / 255
  }
  return salida
}
