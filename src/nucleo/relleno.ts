export interface ImagenRgba {
  data: Uint8ClampedArray
  width: number
  height: number
}

/**
 * Máscara (1 = dentro) de los píxeles parecidos al de (x, y).
 * La tolerancia (0–255) es la diferencia máxima permitida en cualquier canal.
 * La usa el cubo de pintura y la usará la varita mágica.
 */
export function regionSimilar(
  imagen: ImagenRgba, x: number, y: number, tolerancia: number, contiguo: boolean,
): Uint8Array {
  const { data, width, height } = imagen
  const mascara = new Uint8Array(width * height)
  x = Math.floor(x)
  y = Math.floor(y)
  if (x < 0 || y < 0 || x >= width || y >= height) return mascara

  const o = (y * width + x) * 4
  const r = data[o], g = data[o + 1], b = data[o + 2], a = data[o + 3]

  const parecido = (i: number): boolean => {
    const p = i * 4
    // Dos píxeles totalmente transparentes son iguales aunque difiera su color.
    if (a === 0 && data[p + 3] === 0) return true
    return (
      Math.abs(data[p] - r) <= tolerancia &&
      Math.abs(data[p + 1] - g) <= tolerancia &&
      Math.abs(data[p + 2] - b) <= tolerancia &&
      Math.abs(data[p + 3] - a) <= tolerancia
    )
  }

  if (!contiguo) {
    for (let i = 0; i < mascara.length; i++) if (parecido(i)) mascara[i] = 1
    return mascara
  }

  // Relleno por líneas de barrido, sin recursión.
  const pila: number[] = [y * width + x]
  while (pila.length) {
    const semilla = pila.pop()!
    if (mascara[semilla]) continue
    const fila = Math.floor(semilla / width)
    const inicio = fila * width
    const fin = inicio + width
    let izq = semilla
    while (izq > inicio && !mascara[izq - 1] && parecido(izq - 1)) izq--
    let der = semilla
    while (der + 1 < fin && !mascara[der + 1] && parecido(der + 1)) der++
    for (let i = izq; i <= der; i++) mascara[i] = 1
    for (const salto of [-width, width]) {
      if (fila + Math.sign(salto) < 0 || fila + Math.sign(salto) >= height) continue
      let enTramo = false
      for (let i = izq + salto; i <= der + salto; i++) {
        const vale = !mascara[i] && parecido(i)
        if (vale && !enTramo) pila.push(i)
        enTramo = vale
      }
    }
  }
  return mascara
}

/**
 * Cobertura (0–255) del cubo de pintura: 255 en la región y parcial en la franja
 * suavizada que la rodea, para no dejar halo. Desde la región se avanza mientras
 * la diferencia con la semilla siga creciendo (hasta `alcance` píxeles); cada
 * píxel de la franja recibe la fracción que aún le queda del color de la semilla.
 */
export function coberturaSuave(imagen: ImagenRgba, mascara: Uint8Array, x: number, y: number, alcance = 8): Uint8Array {
  const { data, width, height } = imagen
  const cobertura = new Uint8Array(mascara.length)
  const s = (Math.floor(y) * width + Math.floor(x)) * 4
  const semilla = premultiplicado(data, s)
  // Diferencia con la semilla (+1, para que 0 signifique «sin visitar»).
  const dif = new Uint16Array(mascara.length)
  const medir = (i: number) => {
    const p = i * 4, a = data[p + 3] / 255
    return 1 + Math.round(Math.max(
      Math.abs(data[p] * a - semilla[0]), Math.abs(data[p + 1] * a - semilla[1]),
      Math.abs(data[p + 2] * a - semilla[2]), Math.abs(data[p + 3] - semilla[3]),
    ))
  }
  const vecinos = (i: number, visitar: (j: number) => void) => {
    const cx = i % width
    if (cx > 0) visitar(i - 1)
    if (cx < width - 1) visitar(i + 1)
    if (i >= width) visitar(i - width)
    if (i < width * (height - 1)) visitar(i + width)
  }

  const anillos: number[][] = []
  let frente: number[] = []
  for (let i = 0; i < mascara.length; i++) {
    if (!mascara[i]) continue
    cobertura[i] = 255
    let borde = false
    vecinos(i, (j) => { if (!mascara[j]) borde = true })
    if (borde) frente.push(i)
  }
  for (let paso = 0; paso < alcance && frente.length; paso++) {
    const siguiente: number[] = []
    for (const i of frente) {
      const d = mascara[i] ? medir(i) : dif[i]
      vecinos(i, (j) => {
        if (mascara[j] || dif[j]) return
        const dj = medir(j)
        if (dj > d) {
          dif[j] = dj
          siguiente.push(j)
        }
      })
    }
    anillos.push(siguiente)
    frente = siguiente
  }
  // De fuera hacia dentro se propaga el pico de diferencia (el color del contorno).
  const pico = new Uint16Array(mascara.length)
  for (let k = anillos.length - 1; k >= 0; k--) {
    for (const i of anillos[k]) {
      let maximo = dif[i]
      vecinos(i, (j) => { if (dif[j] > dif[i] && pico[j] > maximo) maximo = pico[j] })
      pico[i] = maximo
      cobertura[i] = Math.round(255 * (1 - (dif[i] - 1) / Math.max(1, maximo - 1)))
    }
  }
  return cobertura
}

/** Color premultiplicado [r, g, b, a] del píxel que empieza en el índice dado. */
export function premultiplicado(data: Uint8ClampedArray, i: number): [number, number, number, number] {
  const a = data[i + 3] / 255
  return [data[i] * a, data[i + 1] * a, data[i + 2] * a, data[i + 3]]
}

/**
 * Pinta el color sobre `destino` según la cobertura, modificándolo. En la franja
 * se sustituye la parte de color de la semilla por el color nuevo. La selección,
 * si la hay, limita el resultado.
 */
export function pintarRelleno(
  destino: Uint8ClampedArray, cobertura: Uint8Array, color: readonly [number, number, number],
  semilla: readonly [number, number, number, number] | null, seleccion?: Uint8Array,
): void {
  for (let i = 0; i < cobertura.length; i++) {
    const c = cobertura[i] / 255
    const m = seleccion ? seleccion[i] / 255 : 1
    if (!c || !m) continue
    const p = i * 4
    const d = premultiplicado(destino, p)
    let r: number, g: number, b: number, a: number
    if (c === 1) {
      ;[r, g, b] = color
      a = 255
    } else if (semilla) {
      r = d[0] + c * (color[0] - semilla[0])
      g = d[1] + c * (color[1] - semilla[1])
      b = d[2] + c * (color[2] - semilla[2])
      a = Math.min(255, d[3] + c * (255 - semilla[3]))
    } else {
      r = d[0] + c * (color[0] - d[0])
      g = d[1] + c * (color[1] - d[1])
      b = d[2] + c * (color[2] - d[2])
      a = d[3] + c * (255 - d[3])
    }
    a = d[3] + m * (a - d[3])
    const f = a > 0 ? 255 / a : 0
    destino[p] = (d[0] + m * (r - d[0])) * f
    destino[p + 1] = (d[1] + m * (g - d[1])) * f
    destino[p + 2] = (d[2] + m * (b - d[2])) * f
    destino[p + 3] = a
  }
}
