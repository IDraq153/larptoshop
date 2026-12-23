// Operaciones de Selección > Modificar, calado y suavizado. Funciones puras: trabajan
// solo en el rectángulo de la selección más su margen, así no dependen del lienzo.
import { crearSeleccion, limites, type Seleccion } from './mascara.ts'
import type { Rect } from '../nucleo/tipos.ts'

export const RADIO_MAXIMO = 250

function zonaDe(s: Seleccion, margen: number): Rect {
  const r = limites(s)
  const x = Math.max(0, r.x - margen), y = Math.max(0, r.y - margen)
  return { x, y, ancho: Math.min(s.ancho, r.x + r.ancho + margen) - x, alto: Math.min(s.alto, r.y + r.alto + margen) - y }
}

function recortar(s: Seleccion, z: Rect): Uint8Array {
  const salida = new Uint8Array(z.ancho * z.alto)
  for (let y = 0; y < z.alto; y++) {
    const o = (z.y + y) * s.ancho + z.x
    salida.set(s.datos.subarray(o, o + z.ancho), y * z.ancho)
  }
  return salida
}

function colocar(s: Seleccion, z: Rect, datos: Uint8Array): Seleccion | null {
  const todo = new Uint8Array(s.ancho * s.alto)
  for (let y = 0; y < z.alto; y++) todo.set(datos.subarray(y * z.ancho, (y + 1) * z.ancho), (z.y + y) * s.ancho + z.x)
  return crearSeleccion(s.ancho, s.alto, todo)
}

/** Media en una ventana de radio r, por filas o columnas; fuera se repite el borde. */
function caja(origen: Float32Array, destino: Float32Array, lineas: number, largo: number, salto: number, paso: number, r: number): void {
  const n = 2 * r + 1
  for (let l = 0; l < lineas; l++) {
    const o = l * salto
    let suma = 0
    for (let i = -r; i <= r; i++) suma += origen[o + Math.min(largo - 1, Math.max(0, i)) * paso]
    for (let i = 0; i < largo; i++) {
      destino[o + i * paso] = suma / n
      suma += origen[o + Math.min(largo - 1, i + r + 1) * paso] - origen[o + Math.max(0, i - r) * paso]
    }
  }
}

/** Calado: desenfoque gaussiano aproximado (tres cajas) con sigma = radio / 2. */
export function calar(s: Seleccion | null, radio: number): Seleccion | null {
  if (!s || radio <= 0) return s
  const sigma = Math.min(RADIO_MAXIMO, radio) / 2
  // Radios de las tres cajas cuya varianza conjunta se acerca más a sigma².
  const ideal = Math.sqrt(4 * sigma * sigma + 1)
  let w = Math.floor(ideal)
  if (w % 2 === 0) w--
  const m = Math.round((12 * sigma * sigma - 3 * w * w - 12 * w - 9) / (-4 * w - 4))
  const radios: number[] = [0, 1, 2].map((i) => Math.max(0, ((i < m ? w : w + 2) - 1) / 2))
  if (Math.max(...radios) === 0) radios[0] = 1
  const z = zonaDe(s, radios[0] + radios[1] + radios[2] + 1)
  let a: Float32Array = Float32Array.from(recortar(s, z))
  let b: Float32Array = new Float32Array(a.length)
  for (const r of radios) {
    caja(a, b, z.alto, z.ancho, z.ancho, 1, r)
    caja(b, a, z.ancho, z.alto, 1, z.ancho, r)
  }
  const salida = new Uint8Array(a.length)
  for (let i = 0; i < a.length; i++) salida[i] = Math.round(a[i])
  return colocar(s, z, salida)
}

/** Sin suavizado, los bordes quedan de 0 o 255. */
export function endurecer(s: Seleccion | null): Seleccion | null {
  if (!s) return null
  const datos = new Uint8Array(s.datos.length)
  for (let i = 0; i < datos.length; i++) datos[i] = s.datos[i] >= 128 ? 255 : 0
  return crearSeleccion(s.ancho, s.alto, datos)
}

export function acabar(s: Seleccion | null, suavizado: boolean, calado: number): Seleccion | null {
  return calar(suavizado ? s : endurecer(s), calado)
}

const LEJOS = 1e12

/** Distancia euclídea al cuadrado desde cada píxel al más cercano marcado (Felzenszwalb). */
export function distanciasCuadradas(marcados: Uint8Array, ancho: number, alto: number): Float64Array {
  const d = new Float64Array(ancho * alto)
  for (let i = 0; i < d.length; i++) d[i] = marcados[i] ? 0 : LEJOS
  const n = Math.max(ancho, alto)
  const f = new Float64Array(n), v = new Int32Array(n), limite = new Float64Array(n + 1)
  const linea = (inicio: number, paso: number, largo: number) => {
    for (let i = 0; i < largo; i++) f[i] = d[inicio + i * paso]
    let k = 0
    v[0] = 0
    limite[0] = -Infinity
    limite[1] = Infinity
    for (let q = 1; q < largo; q++) {
      let s: number
      for (;;) {
        const p = v[k]
        s = (f[q] + q * q - (f[p] + p * p)) / (2 * q - 2 * p)
        if (s > limite[k]) break
        k--
      }
      v[++k] = q
      limite[k] = s
      limite[k + 1] = Infinity
    }
    k = 0
    for (let q = 0; q < largo; q++) {
      while (limite[k + 1] < q) k++
      const p = v[k]
      d[inicio + q * paso] = (q - p) * (q - p) + f[p]
    }
  }
  for (let x = 0; x < ancho; x++) linea(x, ancho, alto)
  for (let y = 0; y < alto; y++) linea(y * ancho, 1, ancho)
  return d
}

const cubrir = (v: number) => Math.round(255 * Math.min(1, Math.max(0, v)))

/** Distancia de cada píxel a los de dentro (valor ≥ 128) o a los de fuera. */
function medir(datos: Uint8Array, ancho: number, alto: number, dentro: boolean): Float64Array {
  const marcados = new Uint8Array(datos.length)
  for (let i = 0; i < datos.length; i++) marcados[i] = (datos[i] >= 128) === dentro ? 1 : 0
  return distanciasCuadradas(marcados, ancho, alto)
}

export function expandir(s: Seleccion | null, pixeles: number): Seleccion | null {
  if (!s || pixeles <= 0) return s
  const n = Math.min(RADIO_MAXIMO, Math.round(pixeles))
  const z = zonaDe(s, n + 2)
  const datos = recortar(s, z)
  const d = medir(datos, z.ancho, z.alto, true)
  for (let i = 0; i < datos.length; i++) datos[i] = Math.max(datos[i], cubrir(n + 0.5 - Math.sqrt(d[i])))
  return colocar(s, z, datos)
}

/** Como en Photoshop, los lados que tocan el borde del lienzo no se contraen. */
export function contraer(s: Seleccion | null, pixeles: number): Seleccion | null {
  if (!s || pixeles <= 0) return s
  const n = Math.min(RADIO_MAXIMO, Math.round(pixeles))
  const z = zonaDe(s, n + 2)
  const datos = recortar(s, z)
  const d = medir(datos, z.ancho, z.alto, false)
  for (let i = 0; i < datos.length; i++) datos[i] = Math.min(datos[i], cubrir(Math.sqrt(d[i]) - n - 0.5))
  return colocar(s, z, datos)
}

/** Banda de la anchura dada, centrada en el contorno, con los bordes suavizados. */
export function borde(s: Seleccion | null, anchura: number): Seleccion | null {
  if (!s || anchura <= 0) return s
  const n = Math.min(RADIO_MAXIMO, Math.round(anchura))
  const z = zonaDe(s, n + 2)
  const datos = recortar(s, z)
  const aDentro = medir(datos, z.ancho, z.alto, true)
  const aFuera = medir(datos, z.ancho, z.alto, false)
  for (let i = 0; i < datos.length; i++) {
    // Distancia al contorno: la que separa del otro lado, menos medio píxel.
    const d = Math.sqrt(datos[i] >= 128 ? aFuera[i] : aDentro[i]) - 0.5
    datos[i] = cubrir(n / 2 + 0.5 - d)
  }
  return colocar(s, z, datos)
}

/** «Suavizar»: cada píxel toma lo que domina en su entorno, redondeando picos y huecos. */
export function suavizar(s: Seleccion | null, radio: number): Seleccion | null {
  if (!s || radio <= 0) return s
  const r = Math.min(RADIO_MAXIMO, Math.round(radio))
  const z = zonaDe(s, r + 1)
  const a = Float32Array.from(recortar(s, z)), b = new Float32Array(a.length)
  caja(a, b, z.alto, z.ancho, z.ancho, 1, r)
  caja(b, a, z.ancho, z.alto, 1, z.ancho, r)
  const datos = new Uint8Array(a.length)
  // Una rampa estrecha alrededor de la mitad deja el borde suave pero definido.
  for (let i = 0; i < a.length; i++) datos[i] = cubrir((a[i] - 127.5) / 64 + 0.5)
  return colocar(s, z, datos)
}
