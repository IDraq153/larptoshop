// Ajuste de curvas Bézier a una serie de puntos (algoritmo de Schneider) y trazado
// del contorno de una selección. Puro.
import { ancla, distancia, evaluar, type Ancla, type Segmento, type Subtrazado, type Trazado } from './modelo.ts'
import type { Punto } from '../nucleo/tipos.ts'

const resta = (a: Punto, b: Punto) => ({ x: a.x - b.x, y: a.y - b.y })
const suma = (a: Punto, b: Punto) => ({ x: a.x + b.x, y: a.y + b.y })
const por = (a: Punto, k: number) => ({ x: a.x * k, y: a.y * k })
const escalar = (a: Punto, b: Punto) => a.x * b.x + a.y * b.y
const unitario = (a: Punto) => {
  const l = Math.hypot(a.x, a.y)
  return l ? por(a, 1 / l) : { x: 0, y: 0 }
}

/** La mejor cúbica de extremos y tangentes dados (mínimos cuadrados). */
function generar(p: readonly Punto[], u: readonly number[], t1: Punto, t2: Punto): Segmento {
  const a = p[0], d = p[p.length - 1]
  let c00 = 0, c01 = 0, c11 = 0, x0 = 0, x1 = 0
  p.forEach((q, i) => {
    const t = u[i], s = 1 - t
    const a1 = por(t1, 3 * s * s * t), a2 = por(t2, 3 * s * t * t)
    c00 += escalar(a1, a1)
    c01 += escalar(a1, a2)
    c11 += escalar(a2, a2)
    const resto = resta(q, evaluar([a, a, d, d], t))
    x0 += escalar(a1, resto)
    x1 += escalar(a2, resto)
  })
  const det = c00 * c11 - c01 * c01
  let l1 = det ? (x0 * c11 - x1 * c01) / det : 0
  let l2 = det ? (c00 * x1 - c01 * x0) / det : 0
  const largo = distancia(a, d)
  if (!(l1 > 1e-6 * largo) || !(l2 > 1e-6 * largo) || l1 > largo * 4 || l2 > largo * 4) l1 = l2 = largo / 3
  return [a, suma(a, por(t1, l1)), suma(d, por(t2, l2)), d]
}

/** Newton-Raphson: acerca cada parámetro al punto que representa. */
function reparametrizar(p: readonly Punto[], u: readonly number[], seg: Segmento): number[] {
  const [a, b, c, d] = seg
  return p.map((q, i) => {
    const t = u[i], s = 1 - t
    const f = resta(evaluar(seg, t), q)
    const d1 = suma(suma(por(resta(b, a), 3 * s * s), por(resta(c, b), 6 * s * t)), por(resta(d, c), 3 * t * t))
    const d2 = suma(por(suma(resta(c, por(b, 2)), a), 6 * s), por(suma(resta(d, por(c, 2)), b), 6 * t))
    const den = escalar(d1, d1) + escalar(f, d2)
    return den ? Math.min(1, Math.max(0, t - escalar(f, d1) / den)) : t
  })
}

function ajustarTramo(p: readonly Punto[], t1: Punto, t2: Punto, error: number, salida: Segmento[], hondo = 0): void {
  const a = p[0], d = p[p.length - 1]
  if (p.length === 2) {
    const l = distancia(a, d) / 3
    salida.push([a, suma(a, por(t1, l)), suma(d, por(t2, l)), d])
    return
  }
  const acumulado = [0]
  for (let i = 1; i < p.length; i++) acumulado.push(acumulado[i - 1] + distancia(p[i], p[i - 1]))
  let u = acumulado.map((x) => x / (acumulado[acumulado.length - 1] || 1))
  let peor = 0, max = Infinity
  for (let intento = 0; intento < 6; intento++) {
    const seg = generar(p, u, t1, t2)
    max = 0
    p.forEach((q, i) => {
      const e = distancia(evaluar(seg, u[i]), q)
      if (e > max) {
        max = e
        peor = i
      }
    })
    if (max <= error) return void salida.push(seg)
    if (max > error * 6) break
    u = reparametrizar(p, u, seg)
  }
  if (hondo > 24) return void salida.push(generar(p, u, t1, t2))
  const corte = Math.min(p.length - 2, Math.max(1, peor))
  const centro = unitario(resta(p[corte - 1], p[corte + 1]))
  ajustarTramo(p.slice(0, corte + 1), t1, centro, error, salida, hondo + 1)
  ajustarTramo(p.slice(corte), por(centro, -1), t2, error, salida, hondo + 1)
}

/** Índices donde la línea dobla más de ~60°: ahí va una esquina. */
function esquinas(p: readonly Punto[], cerrado: boolean, alcance: number): number[] {
  const n = p.length
  const vecino = (i: number, paso: number): Punto | null => {
    for (let k = 1; k < n; k++) {
      const j = i + paso * k
      if (!cerrado && (j < 0 || j >= n)) return p[paso < 0 ? 0 : n - 1]
      const q = p[((j % n) + n) % n]
      if (distancia(p[i], q) >= alcance) return q
    }
    return null
  }
  const giro = (i: number) => {
    const antes = vecino(i, -1), despues = vecino(i, 1)
    if (!antes || !despues) return 0
    const a = unitario(resta(p[i], antes)), b = unitario(resta(despues, p[i]))
    return Math.acos(Math.max(-1, Math.min(1, escalar(a, b))))
  }
  const angulos = p.map((_, i) => (!cerrado && (i === 0 || i === n - 1) ? 0 : giro(i)))
  const elegidas: number[] = []
  const orden = angulos.map((_, i) => i).filter((i) => angulos[i] > Math.PI / 3).sort((a, b) => angulos[b] - angulos[a])
  for (const i of orden) if (elegidas.every((j) => distancia(p[i], p[j]) > alcance)) elegidas.push(i)
  return elegidas.sort((a, b) => a - b)
}

/** Convierte una línea de puntos en un subtrazado que no se aparta más de `error` píxeles. */
export function ajustarCurvas(puntos: readonly Punto[], error: number, cerrado = false): Subtrazado | null {
  let p = puntos.filter((q, i) => !i || distancia(q, puntos[i - 1]) > 1e-3)
  if (cerrado && p.length > 2 && distancia(p[0], p[p.length - 1]) < 1e-3) p = p.slice(0, -1)
  if (p.length < 2) return null
  if (p.length < 3) cerrado = false
  let cortes = esquinas(p, cerrado, Math.max(3, error * 3))
  if (cerrado) {
    // Se empieza en una esquina (o en el primer punto) y se vuelve a él.
    const desde = cortes[0] ?? 0
    const n = p.length
    p = [...p.slice(desde), ...p.slice(0, desde), p[desde]]
    cortes = cortes.map((i) => (i - desde + n) % n).filter((i) => i > 0)
  }
  const extremos = [0, ...cortes.filter((i) => i > 0 && i < p.length - 1), p.length - 1]
  const lisoEnElCierre = cerrado && !esquinas(puntos, true, Math.max(3, error * 3)).length
  const salida: Segmento[] = []
  for (let k = 0; k + 1 < extremos.length; k++) {
    const tramo = p.slice(extremos[k], extremos[k + 1] + 1)
    const m = tramo.length
    let t1 = unitario(resta(tramo[Math.min(m - 1, 2)], tramo[0]))
    let t2 = unitario(resta(tramo[Math.max(0, m - 3)], tramo[m - 1]))
    if (lisoEnElCierre && extremos.length === 2 && p.length > 3) {
      t1 = unitario(resta(p[1], p[p.length - 2]))
      t2 = por(t1, -1)
    }
    ajustarTramo(tramo, t1, t2, error, salida)
  }
  const recta = (s: Segmento) => {
    const [a, b, c, d] = s
    const l = distancia(a, d)
    const fuera = (q: Punto) => (l ? Math.abs((d.x - a.x) * (q.y - a.y) - (d.y - a.y) * (q.x - a.x)) / l : distancia(q, a))
    return fuera(b) < error / 2 && fuera(c) < error / 2
  }
  const anclas: Ancla[] = []
  const total = cerrado ? salida.length : salida.length + 1
  for (let i = 0; i < total; i++) {
    const antes = salida[i - 1] ?? (cerrado ? salida[salida.length - 1] : undefined)
    const despues = salida[i]
    const a = despues ? despues[0] : antes![3]
    const ent = antes && !recta(antes) ? antes[2] : undefined
    const sal = despues && !recta(despues) ? despues[1] : undefined
    const u = ent && unitario(resta(a, ent)), v = sal && unitario(resta(sal, a))
    anclas.push(ancla(a, ent, sal, !!u && !!v && escalar(u, v) > 0.995))
  }
  return { anclas, cerrado }
}

/** Contornos (por los bordes de píxel) de los valores ≥ 128; los huecos salen aparte. */
export function contornosDeMascara(datos: Uint8Array, ancho: number, alto: number): Punto[][] {
  const dentro = (x: number, y: number) => x >= 0 && y >= 0 && x < ancho && y < alto && datos[y * ancho + x] >= 128
  // Aristas dirigidas con lo seleccionado a la derecha. Direcciones: 0 este, 1 sur, 2 oeste, 3 norte.
  const paso = ancho + 1
  const salientes = new Uint8Array(paso * (alto + 1))
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      if (!dentro(x, y)) continue
      if (!dentro(x, y - 1)) salientes[y * paso + x] |= 1
      if (!dentro(x + 1, y)) salientes[y * paso + x + 1] |= 2
      if (!dentro(x, y + 1)) salientes[(y + 1) * paso + x + 1] |= 4
      if (!dentro(x - 1, y)) salientes[(y + 1) * paso + x] |= 8
    }
  }
  const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1]
  const contornos: Punto[][] = []
  for (let inicio = 0; inicio < salientes.length; inicio++) {
    while (salientes[inicio]) {
      let v = inicio
      let dir = [0, 1, 2, 3].find((d) => salientes[inicio] & (1 << d))!
      const puntos: Punto[] = []
      for (;;) {
        salientes[v] &= ~(1 << dir)
        const x = v % paso, y = Math.floor(v / paso)
        // El punto medio de cada arista suaviza la escalera sin mover los lados rectos.
        puntos.push({ x, y }, { x: x + DX[dir] / 2, y: y + DY[dir] / 2 })
        v += DY[dir] * paso + DX[dir]
        const sig = [(dir + 1) % 4, dir, (dir + 3) % 4].find((d) => salientes[v] & (1 << d))
        if (sig === undefined) break
        dir = sig
      }
      contornos.push(puntos)
    }
  }
  return contornos
}

/** Douglas-Peucker en una línea cerrada. */
export function simplificar(p: readonly Punto[], tolerancia: number): Punto[] {
  if (p.length < 4) return [...p]
  let lejos = 0
  for (let i = 1; i < p.length; i++) if (distancia(p[i], p[0]) > distancia(p[lejos], p[0])) lejos = i
  const conservar = new Set([0, lejos])
  const pila: [number, number][] = [[0, lejos], [lejos, p.length]]
  while (pila.length) {
    const [i, j] = pila.pop()!
    const a = p[i], b = p[j % p.length]
    const l = distancia(a, b)
    let max = 0, k = -1
    for (let m = i + 1; m < j; m++) {
      const q = p[m]
      const d = l ? Math.abs((b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x)) / l : distancia(q, a)
      if (d > max) {
        max = d
        k = m
      }
    }
    if (max > tolerancia) {
      conservar.add(k)
      pila.push([i, k], [k, j])
    }
  }
  return p.filter((_, i) => conservar.has(i))
}

/** «Crear trazado desde la selección»: tolerancia de 0,5 a 10 px, como en Photoshop. */
export function trazadoDesdeMascara(datos: Uint8Array, ancho: number, alto: number, tolerancia: number): Trazado {
  return contornosDeMascara(datos, ancho, alto).flatMap((c): Subtrazado[] => {
    if (c.length < 6) return []
    // Lo recto queda recto: primero se simplifica y luego se ajusta sobre puntos repartidos.
    const s = simplificar(c, tolerancia)
    if (s.length < 3) return []
    const densos: Punto[] = []
    s.forEach((a, i) => {
      const b = s[(i + 1) % s.length]
      const n = Math.max(1, Math.ceil(distancia(a, b) / 4))
      for (let k = 0; k < n; k++) densos.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n })
    })
    const sub = ajustarCurvas(densos, Math.max(0.5, tolerancia), true)
    return sub ? [sub] : []
  }).map((s, i) => (i === 0 ? { ...s, op: 'unir' as const } : s))
}
