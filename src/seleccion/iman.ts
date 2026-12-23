// Lazo magnético: camino de coste mínimo sobre el gradiente («live wire») en una
// ventana local. Funciones puras sobre píxeles; la herramienta decide la ventana.
import type { Punto } from '../nucleo/tipos.ts'

/** Gradiente (Sobel) de la mayor diferencia entre canales; 0 en el borde de la ventana. */
export function gradiente(datos: Uint8ClampedArray, ancho: number, alto: number): Float32Array {
  const g = new Float32Array(ancho * alto)
  for (let y = 0; y < alto; y++) {
    const a = Math.max(0, y - 1) * ancho, c = y * ancho, b = Math.min(alto - 1, y + 1) * ancho
    for (let x = 0; x < ancho; x++) {
      const i = Math.max(0, x - 1), d = Math.min(ancho - 1, x + 1)
      let m = 0
      for (let k = 0; k < 4; k++) {
        const v = (j: number) => datos[j * 4 + k]
        const gx = v(a + d) + 2 * v(c + d) + v(b + d) - v(a + i) - 2 * v(c + i) - v(b + i)
        const gy = v(b + i) + 2 * v(b + x) + v(b + d) - v(a + i) - 2 * v(a + x) - v(a + d)
        const n = Math.hypot(gx, gy) / 4
        if (n > m) m = n
      }
      g[c + x] = m
    }
  }
  return g
}

/**
 * Coste de pisar cada píxel: bajo en los bordes marcados. `contraste` (1–100) es la
 * parte del borde más fuerte de la ventana por debajo de la cual se ignora.
 */
export function costes(grad: Float32Array, contraste: number): Float32Array {
  let max = 1
  for (const v of grad) if (v > max) max = v
  // Un suelo evita que el ruido de una zona lisa parezca un borde.
  max = Math.max(max, 24)
  const umbral = contraste / 100
  const c = new Float32Array(grad.length)
  for (let i = 0; i < c.length; i++) {
    const n = grad[i] / max
    const fuerza = n < umbral ? 0 : n
    c[i] = 0.02 + (1 - fuerza) * (1 - fuerza)
  }
  return c
}

/** Montículo binario de (prioridad, índice). */
class Monticulo {
  private p: number[] = []
  private v: number[] = []
  get vacio() { return this.v.length === 0 }
  meter(prioridad: number, valor: number): void {
    let i = this.v.length
    while (i > 0) {
      const padre = (i - 1) >> 1
      if (this.p[padre] <= prioridad) break
      this.p[i] = this.p[padre]
      this.v[i] = this.v[padre]
      i = padre
    }
    this.p[i] = prioridad
    this.v[i] = valor
  }
  sacar(): [number, number] {
    const primero: [number, number] = [this.p[0], this.v[0]]
    const prioridad = this.p.pop()!, valor = this.v.pop()!
    const n = this.v.length
    if (n) {
      let i = 0
      for (;;) {
        let h = 2 * i + 1
        if (h >= n) break
        if (h + 1 < n && this.p[h + 1] < this.p[h]) h++
        if (this.p[h] >= prioridad) break
        this.p[i] = this.p[h]
        this.v[i] = this.v[h]
        i = h
      }
      this.p[i] = prioridad
      this.v[i] = valor
    }
    return primero
  }
}

/**
 * Dijkstra de `desde` a `hasta` (índices de la ventana) con 8 vecinos. `permitido`
 * limita la búsqueda. Devuelve los índices del camino, o null si no hay.
 */
export function caminoMinimo(
  coste: Float32Array, ancho: number, alto: number, desde: number, hasta: number, permitido?: Uint8Array,
): number[] | null {
  const dist = new Float64Array(coste.length).fill(Infinity)
  const previo = new Int32Array(coste.length).fill(-1)
  const cola = new Monticulo()
  dist[desde] = 0
  cola.meter(0, desde)
  while (!cola.vacio) {
    const [d, i] = cola.sacar()
    if (i === hasta) break
    if (d > dist[i]) continue
    const x = i % ancho, y = (i - x) / ancho
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy
        if ((!dx && !dy) || nx < 0 || ny < 0 || nx >= ancho || ny >= alto) continue
        const j = ny * ancho + nx
        if (permitido && !permitido[j]) continue
        const nuevo = d + coste[j] * (dx && dy ? Math.SQRT2 : 1)
        if (nuevo < dist[j]) {
          dist[j] = nuevo
          previo[j] = i
          cola.meter(nuevo, j)
        }
      }
    }
  }
  if (desde !== hasta && previo[hasta] < 0) return null
  const camino = [hasta]
  while (camino[camino.length - 1] !== desde) camino.push(previo[camino[camino.length - 1]])
  return camino.reverse()
}

/** Marca un disco de radio dado alrededor de cada punto del recorrido del puntero. */
export function pasillo(puntos: readonly Punto[], radio: number, ancho: number, alto: number): Uint8Array {
  const m = new Uint8Array(ancho * alto)
  const disco = (cx: number, cy: number) => {
    for (let y = Math.max(0, Math.floor(cy - radio)); y <= Math.min(alto - 1, Math.ceil(cy + radio)); y++) {
      const t = radio * radio - (y - cy) * (y - cy)
      if (t < 0) continue
      const dx = Math.sqrt(t)
      const a = Math.max(0, Math.floor(cx - dx)), b = Math.min(ancho - 1, Math.ceil(cx + dx))
      if (b >= a) m.fill(1, y * ancho + a, y * ancho + b + 1)
    }
  }
  puntos.forEach((p, i) => {
    const q = puntos[i + 1] ?? p
    const pasos = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / Math.max(1, radio / 2)))
    for (let k = 0; k <= pasos; k++) disco(p.x + ((q.x - p.x) * k) / pasos, p.y + ((q.y - p.y) * k) / pasos)
  })
  return m
}

/** El píxel de borde más fuerte (ponderado por cercanía) a `radio` del puntero. */
export function bordeCercano(grad: Float32Array, ancho: number, alto: number, p: Punto, radio: number, contraste: number): Punto {
  let max = 24
  for (const v of grad) if (v > max) max = v
  let mejor = p, valor = (max * contraste) / 100
  for (let y = Math.max(0, Math.floor(p.y - radio)); y <= Math.min(alto - 1, Math.ceil(p.y + radio)); y++) {
    for (let x = Math.max(0, Math.floor(p.x - radio)); x <= Math.min(ancho - 1, Math.ceil(p.x + radio)); x++) {
      const d = Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y)
      if (d > radio) continue
      const v = grad[y * ancho + x] * (1 - (0.5 * d) / radio)
      if (v > valor) {
        valor = v
        mejor = { x: x + 0.5, y: y + 0.5 }
      }
    }
  }
  return mejor
}

export interface OpcionesIman { anchura: number; contraste: number }

/**
 * Tramo entre el ancla y el puntero dentro de una ventana ya leída (coordenadas de
 * la ventana): el final se pega al borde y el camino no se aleja del recorrido.
 */
export function tramoMagnetico(
  datos: Uint8ClampedArray, ancho: number, alto: number, ancla: Punto, recorrido: readonly Punto[], op: OpcionesIman, pegar = true,
): Punto[] {
  const puntero = recorrido[recorrido.length - 1] ?? ancla
  const grad = gradiente(datos, ancho, alto)
  const fin = pegar ? bordeCercano(grad, ancho, alto, puntero, op.anchura, op.contraste) : puntero
  const dentro = (v: number, n: number) => Math.min(n - 1, Math.max(0, Math.floor(v)))
  const indice = (p: Punto) => dentro(p.y, alto) * ancho + dentro(p.x, ancho)
  const zona = pasillo([ancla, ...recorrido, fin], op.anchura, ancho, alto)
  const camino = caminoMinimo(costes(grad, op.contraste), ancho, alto, indice(ancla), indice(fin), zona)
  if (!camino) return [ancla, fin]
  return camino.map((i) => ({ x: (i % ancho) + 0.5, y: Math.floor(i / ancho) + 0.5 }))
}
