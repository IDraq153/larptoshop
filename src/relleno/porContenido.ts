// Relleno según el contenido: PatchMatch multiescala con votación por parches
// (Barnes et al. 2009; Wexler et al. 2007). Puro y determinista.
import { azar } from '../pincel/puntas.ts'

export const HUECO_MAXIMO = 300_000
export const REGION_MAXIMA = 2_000_000
const R = 3
const LADO = R * 2 + 1

interface Nivel {
  w: number
  h: number
  img: Float32Array
  hueco: Uint8Array
  /** Centros cuyo parche entero es válido como origen. */
  origen: Uint8Array
  origenes: Int32Array
  /** Centros cuyo parche toca el hueco. */
  destinos: Int32Array
}

function integral(m: Uint8Array, w: number, h: number): (x0: number, y0: number, x1: number, y1: number) => number {
  const s = new Int32Array((w + 1) * (h + 1))
  for (let y = 0; y < h; y++) {
    let fila = 0
    for (let x = 0; x < w; x++) {
      fila += m[y * w + x]
      s[(y + 1) * (w + 1) + x + 1] = s[y * (w + 1) + x + 1] + fila
    }
  }
  return (x0, y0, x1, y1) =>
    s[y1 * (w + 1) + x1] - s[y0 * (w + 1) + x1] - s[y1 * (w + 1) + x0] + s[y0 * (w + 1) + x0]
}

function preparar(img: Float32Array, hueco: Uint8Array, w: number, h: number): Nivel {
  const malo = new Uint8Array(w * h)
  for (let i = 0; i < malo.length; i++) malo[i] = hueco[i] || !img[i * 4 + 3] ? 1 : 0
  const malos = integral(malo, w, h), huecos = integral(hueco, w, h)
  const origen = new Uint8Array(w * h)
  const origenes: number[] = [], destinos: number[] = []
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dentro = x >= R && y >= R && x < w - R && y < h - R
      if (dentro && !malos(x - R, y - R, x + R + 1, y + R + 1)) {
        origen[y * w + x] = 1
        origenes.push(y * w + x)
      }
      if (huecos(Math.max(0, x - R), Math.max(0, y - R), Math.min(w, x + R + 1), Math.min(h, y + R + 1))) destinos.push(y * w + x)
    }
  }
  return { w, h, img, hueco, origen, origenes: Int32Array.from(origenes), destinos: Int32Array.from(destinos) }
}

function reducir(n: Nivel): Nivel {
  const w = Math.ceil(n.w / 2), h = Math.ceil(n.h / 2)
  const img = new Float32Array(w * h * 4), hueco = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const suma = [0, 0, 0, 0]
      let cuantos = 0
      for (let j = 0; j < 2; j++) {
        for (let i = 0; i < 2; i++) {
          const k = Math.min(n.h - 1, y * 2 + j) * n.w + Math.min(n.w - 1, x * 2 + i)
          if (n.hueco[k]) {
            hueco[y * w + x] = 1
            continue
          }
          for (let c = 0; c < 4; c++) suma[c] += n.img[k * 4 + c]
          cuantos++
        }
      }
      for (let c = 0; c < 4; c++) img[(y * w + x) * 4 + c] = cuantos ? suma[c] / cuantos : 0
    }
  }
  return preparar(img, hueco, w, h)
}

/** Distancia entre el parche destino (centro t) y el origen (centro s), con corte. */
function distancia(n: Nivel, t: number, s: number, tope: number): number {
  const { w, h, img } = n
  const tx = t % w, ty = (t / w) | 0
  let suma = 0, contados = 0
  for (let j = -R; j <= R; j++) {
    if (ty + j < 0 || ty + j >= h) continue
    for (let i = -R; i <= R; i++) {
      if (tx + i < 0 || tx + i >= w) continue
      const a = (t + j * w + i) * 4, b = (s + j * w + i) * 4
      const r = img[a] - img[b], g = img[a + 1] - img[b + 1], z = img[a + 2] - img[b + 2], q = img[a + 3] - img[b + 3]
      suma += r * r + g * g + z * z + q * q
      contados++
    }
    // Se compara la media parcial: en el borde de la imagen el parche es menor.
    if (suma > tope * LADO * LADO) return Infinity
  }
  return contados ? suma / contados : Infinity
}

function buscar(n: Nivel, nnf: Int32Array, coste: Float32Array, iteracion: number, al: () => number): void {
  const { w, h, destinos, origen } = n
  const atras = iteracion % 2 === 1
  const probar = (t: number, s: number) => {
    if (s === nnf[t] || !origen[s]) return
    const d = distancia(n, t, s, coste[t])
    if (d < coste[t]) {
      coste[t] = d
      nnf[t] = s
    }
  }
  for (let k = 0; k < destinos.length; k++) {
    const t = destinos[atras ? destinos.length - 1 - k : k]
    const x = t % w
    const paso = atras ? 1 : -1
    // Propagación: el vecino ya revisado, desplazado un píxel.
    if (x + paso >= 0 && x + paso < w && nnf[t + paso] >= 0) probar(t, nnf[t + paso] - paso)
    const vecino = t + paso * w
    if (vecino >= 0 && vecino < w * h && nnf[vecino] >= 0) probar(t, nnf[vecino] - paso * w)
    // Búsqueda aleatoria alrededor de lo mejor, con radio decreciente.
    const bx = nnf[t] % w, by = (nnf[t] / w) | 0
    for (let radio = Math.max(w, h); radio >= 1; radio >>= 1) {
      const sx = bx + Math.floor((al() * 2 - 1) * radio), sy = by + Math.floor((al() * 2 - 1) * radio)
      if (sx >= 0 && sy >= 0 && sx < w && sy < h) probar(t, sy * w + sx)
    }
  }
}

/** Cada píxel del hueco es la media de lo que proponen los parches que lo cubren. */
function votar(n: Nivel, nnf: Int32Array, coste: Float32Array, nitidez: number): void {
  const { w, h, img, hueco, destinos } = n
  const muestra: number[] = []
  for (let k = 0; k < destinos.length; k += Math.max(1, (destinos.length / 500) | 0)) muestra.push(coste[destinos[k]])
  muestra.sort((a, b) => a - b)
  const sigma = Math.max(1, (muestra[(muestra.length * 0.5) | 0] || 1) * nitidez)
  const suma = new Float32Array(w * h * 4), pesos = new Float32Array(w * h)
  for (const t of destinos) {
    const s = nnf[t]
    const peso = Math.exp(-Math.min(30, coste[t] / sigma)) + 1e-6
    const tx = t % w, ty = (t / w) | 0
    for (let j = -R; j <= R; j++) {
      if (ty + j < 0 || ty + j >= h) continue
      for (let i = -R; i <= R; i++) {
        const p = t + j * w + i
        if (tx + i < 0 || tx + i >= w || !hueco[p]) continue
        const o = (s + j * w + i) * 4
        for (let c = 0; c < 4; c++) suma[p * 4 + c] += img[o + c] * peso
        pesos[p] += peso
      }
    }
  }
  for (let p = 0; p < pesos.length; p++) {
    if (pesos[p]) for (let c = 0; c < 4; c++) img[p * 4 + c] = suma[p * 4 + c] / pesos[p]
  }
}

/** Primera estimación: se rellena desde el borde hacia dentro. */
function difundir(n: Nivel): void {
  const { w, h, img, hueco } = n
  const falta = hueco.slice()
  let pendientes: number[] = []
  for (let i = 0; i < falta.length; i++) if (falta[i]) pendientes.push(i)
  while (pendientes.length) {
    const resto: number[] = [], hechos: number[] = []
    for (const p of pendientes) {
      const x = p % w
      const vecinos = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w].filter((v) => v >= 0 && v < w * h && !falta[v] && img[v * 4 + 3] > 0)
      if (!vecinos.length) {
        resto.push(p)
        continue
      }
      for (let c = 0; c < 4; c++) img[p * 4 + c] = vecinos.reduce((s, v) => s + img[v * 4 + c], 0) / vecinos.length
      hechos.push(p)
    }
    if (!hechos.length) break
    for (const p of hechos) falta[p] = 0
    pendientes = resto
  }
}

export function rellenarContenido(
  datos: Uint8ClampedArray, ancho: number, alto: number, hueco: Uint8Array,
  alAvanzar?: (fraccion: number) => void,
): Uint8ClampedArray {
  const al = azar(1234)
  const niveles = [preparar(Float32Array.from(datos), hueco, ancho, alto)]
  if (!niveles[0].origenes.length) throw new Error('No hay suficiente imagen alrededor de la selección para rellenarla.')
  if (!niveles[0].destinos.length) return new Uint8ClampedArray(datos)
  while (niveles.length < 7) {
    const n = niveles[niveles.length - 1]
    if (Math.min(n.w, n.h) < LADO * 4) break
    const menor = reducir(n)
    if (menor.origenes.length < 8) break
    niveles.push(menor)
  }
  const iteraciones = (i: number) => (i === 0 ? 3 : i === 1 ? 4 : 7)
  const trabajoTotal = niveles.reduce((s, n, i) => s + n.destinos.length * iteraciones(i), 0)
  let hecho = 0
  let anterior: { n: Nivel; nnf: Int32Array } | null = null

  for (let i = niveles.length - 1; i >= 0; i--) {
    const n = niveles[i]
    const { w, h, destinos, origenes, origen } = n
    const nnf = new Int32Array(w * h).fill(-1)
    const coste = new Float32Array(w * h).fill(Infinity)
    const cualquiera = () => origenes[(al() * origenes.length) | 0]
    for (const t of destinos) {
      let s = -1
      if (anterior) {
        const a: { n: Nivel; nnf: Int32Array } = anterior
        const x = t % w, y = (t / w) | 0
        const c = Math.min(a.n.h - 1, y >> 1) * a.n.w + Math.min(a.n.w - 1, x >> 1)
        const previo = a.nnf[c]
        if (previo >= 0) {
          const sx = (previo % a.n.w) * 2 + (x & 1), sy = ((previo / a.n.w) | 0) * 2 + (y & 1)
          if (sx < w && sy < h && origen[sy * w + sx]) s = sy * w + sx
        }
      }
      nnf[t] = s < 0 ? cualquiera() : s
    }
    if (anterior) {
      coste.fill(0)
      votar(n, nnf, coste, 1)
    } else difundir(n)
    for (const t of destinos) coste[t] = distancia(n, t, nnf[t], Infinity)

    const total = iteraciones(i)
    for (let k = 0; k < total; k++) {
      buscar(n, nnf, coste, k, al)
      // En la última pasada manda el mejor parche: la textura queda nítida.
      votar(n, nnf, coste, i === 0 && k === total - 1 ? 0.08 : 0.5)
      for (const t of destinos) coste[t] = distancia(n, t, nnf[t], Infinity)
      hecho += destinos.length
      alAvanzar?.(hecho / trabajoTotal)
    }
    anterior = { n, nnf }
  }
  const salida = new Uint8ClampedArray(datos)
  const img = niveles[0].img
  for (let p = 0; p < hueco.length; p++) {
    if (hueco[p]) for (let c = 0; c < 4; c++) salida[p * 4 + c] = img[p * 4 + c]
  }
  return salida
}

/** Zona de trabajo: la caja del hueco más un margen, sin pasar del límite. */
export function regionDeTrabajo(
  caja: { x: number; y: number; ancho: number; alto: number }, anchoDoc: number, altoDoc: number,
): { x: number; y: number; ancho: number; alto: number } {
  let margen = Math.max(48, Math.round(Math.max(caja.ancho, caja.alto) * 0.75))
  for (;;) {
    const x = Math.max(0, caja.x - margen), y = Math.max(0, caja.y - margen)
    const ancho = Math.min(anchoDoc, caja.x + caja.ancho + margen) - x
    const alto = Math.min(altoDoc, caja.y + caja.alto + margen) - y
    if (ancho * alto <= REGION_MAXIMA || margen <= 16) return { x, y, ancho, alto }
    margen = Math.floor(margen * 0.8)
  }
}
