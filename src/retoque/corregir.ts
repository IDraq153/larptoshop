// Pincel corrector: clonado sin costuras (ecuación de Poisson). A los píxeles de
// origen se les suma una corrección suave que, en el borde del trazo, iguala su
// color y luminosidad con los del destino. La textura del origen se conserva.

/** Por encima de este área la corrección, que es suave, se calcula reducida. */
const PIXELES_SOLUCION = 600_000
const BARRIDOS = 40

interface Rejilla {
  ancho: number
  alto: number
  /** 0: incógnita; 1: borde con valor conocido; 2: sin dato. */
  tipo: Uint8Array
  /** Tres canales por píxel. */
  valor: Float32Array
}

/** Media de bloques de f × f; una celda solo es incógnita si no toca ningún borde conocido. */
function reducir(r: Rejilla, f: number): Rejilla {
  const ancho = Math.ceil(r.ancho / f), alto = Math.ceil(r.alto / f)
  const tipo = new Uint8Array(ancho * alto)
  const valor = new Float32Array(ancho * alto * 3)
  const conocidos = new Uint32Array(ancho * alto)
  const libres = new Uint32Array(ancho * alto)
  for (let y = 0; y < r.alto; y++) {
    for (let x = 0; x < r.ancho; x++) {
      const i = y * r.ancho + x
      const j = Math.floor(y / f) * ancho + Math.floor(x / f)
      if (r.tipo[i] === 0) libres[j]++
      else if (r.tipo[i] === 1) {
        conocidos[j]++
        for (let c = 0; c < 3; c++) valor[j * 3 + c] += r.valor[i * 3 + c]
      }
    }
  }
  for (let j = 0; j < tipo.length; j++) {
    if (conocidos[j]) {
      tipo[j] = 1
      for (let c = 0; c < 3; c++) valor[j * 3 + c] /= conocidos[j]
    } else tipo[j] = libres[j] ? 0 : 2
  }
  return { ancho, alto, tipo, valor }
}

/** Gauss-Seidel con sobrerrelajación, alternando el sentido. */
function relajar(r: Rejilla, barridos: number): void {
  const { ancho, alto, tipo, valor } = r
  for (let n = 0; n < barridos; n++) {
    const atras = n % 2 === 1
    for (let k = 0; k < tipo.length; k++) {
      const i = atras ? tipo.length - 1 - k : k
      if (tipo[i] !== 0) continue
      const x = i % ancho, y = (i - x) / ancho
      const a = x > 0 && tipo[i - 1] !== 2 ? i - 1 : -1
      const b = x < ancho - 1 && tipo[i + 1] !== 2 ? i + 1 : -1
      const c = y > 0 && tipo[i - ancho] !== 2 ? i - ancho : -1
      const d = y < alto - 1 && tipo[i + ancho] !== 2 ? i + ancho : -1
      const vecinos = (a >= 0 ? 1 : 0) + (b >= 0 ? 1 : 0) + (c >= 0 ? 1 : 0) + (d >= 0 ? 1 : 0)
      if (!vecinos) continue
      for (let q = 0; q < 3; q++) {
        const suma = (a >= 0 ? valor[a * 3 + q] : 0) + (b >= 0 ? valor[b * 3 + q] : 0) +
          (c >= 0 ? valor[c * 3 + q] : 0) + (d >= 0 ? valor[d * 3 + q] : 0)
        valor[i * 3 + q] += 1.5 * (suma / vecinos - valor[i * 3 + q])
      }
    }
  }
}

/** De grueso a fino: la solución reducida sirve de punto de partida. */
function resolver(r: Rejilla): void {
  if (r.ancho > 4 && r.alto > 4) {
    const g = reducir(r, 2)
    resolver(g)
    for (let y = 0; y < r.alto; y++) {
      for (let x = 0; x < r.ancho; x++) {
        const i = y * r.ancho + x
        if (r.tipo[i] !== 0) continue
        const j = (y >> 1) * g.ancho + (x >> 1)
        for (let c = 0; c < 3; c++) r.valor[i * 3 + c] = g.valor[j * 3 + c]
      }
    }
  }
  relajar(r, BARRIDOS)
}

/**
 * Devuelve el destino con la zona cubierta corregida. `destino` y `fuente` son
 * RGBA de la misma medida; `cobertura` (0–255) es la forma del trazo.
 */
export function corregir(
  destino: Uint8ClampedArray, fuente: Uint8ClampedArray, cobertura: Uint8Array,
  ancho: number, alto: number, opacidad = 1,
): Uint8ClampedArray {
  const n = ancho * alto
  const factor = Math.max(1, Math.ceil(Math.sqrt(n / PIXELES_SOLUCION)))
  // Diferencia destino − origen fuera del trazo: es la condición de contorno.
  const completa: Rejilla = { ancho, alto, tipo: new Uint8Array(n), valor: new Float32Array(n * 3) }
  for (let i = 0; i < n; i++) {
    if (cobertura[i]) continue
    const p = i * 4
    if (!destino[p + 3] || !fuente[p + 3]) {
      completa.tipo[i] = 2
      continue
    }
    completa.tipo[i] = 1
    for (let c = 0; c < 3; c++) completa.valor[i * 3 + c] = destino[p + c] - fuente[p + c]
  }
  const rejilla = factor > 1 ? reducir(completa, factor) : completa
  resolver(rejilla)

  const salida = new Uint8ClampedArray(destino)
  const g = rejilla.valor
  for (let y = 0; y < alto; y++) {
    const gy = Math.min(rejilla.alto - 1, Math.max(0, (y + 0.5) / factor - 0.5))
    const y0 = Math.floor(gy), y1 = Math.min(rejilla.alto - 1, y0 + 1), fy = gy - y0
    for (let x = 0; x < ancho; x++) {
      const i = y * ancho + x
      if (!cobertura[i]) continue
      const p = i * 4
      if (!fuente[p + 3]) continue
      const gx = Math.min(rejilla.ancho - 1, Math.max(0, (x + 0.5) / factor - 0.5))
      const x0 = Math.floor(gx), x1 = Math.min(rejilla.ancho - 1, x0 + 1), fx = gx - x0
      const a = (cobertura[i] / 255) * opacidad
      const alfa = destino[p + 3] + (fuente[p + 3] - destino[p + 3]) * a
      // Sobre un destino transparente no hay nada con lo que mezclar.
      const mezcla = destino[p + 3] ? a : 1
      for (let c = 0; c < 3; c++) {
        const arriba = g[(y0 * rejilla.ancho + x0) * 3 + c] * (1 - fx) + g[(y0 * rejilla.ancho + x1) * 3 + c] * fx
        const abajo = g[(y1 * rejilla.ancho + x0) * 3 + c] * (1 - fx) + g[(y1 * rejilla.ancho + x1) * 3 + c] * fx
        const sanado = Math.min(255, Math.max(0, fuente[p + c] + arriba * (1 - fy) + abajo * fy))
        salida[p + c] = destino[p + c] + (sanado - destino[p + c]) * mezcla
      }
      salida[p + 3] = alfa
    }
  }
  return salida
}
