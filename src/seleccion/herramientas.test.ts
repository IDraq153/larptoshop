import { describe, expect, it } from 'vitest'
import { caminoMinimo, tramoMagnetico } from './iman.ts'
import { seleccionarRapida } from './rapida.ts'
import { borde, calar, contraer, expandir, suavizar } from './modificar.ts'
import { extender, similar } from './color.ts'
import { crearSeleccion, limites, type Seleccion } from './mascara.ts'

/** Imagen RGBA blanca con lo que diga `dentro` en azul. */
function imagen(ancho: number, alto: number, dentro: (x: number, y: number) => boolean) {
  const data = new Uint8ClampedArray(ancho * alto * 4).fill(255)
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) if (dentro(x + 0.5, y + 0.5)) data.set([30, 80, 160, 255], (y * ancho + x) * 4)
  }
  return { data, width: ancho, height: alto }
}
function cuadrado(lado = 100, desde = 30, hasta = 70): Seleccion {
  const d = new Uint8Array(lado * lado)
  for (let y = desde; y < hasta; y++) d.fill(255, y * lado + desde, y * lado + hasta)
  return crearSeleccion(lado, lado, d)!
}
const en = (s: Seleccion, x: number, y: number) => s.datos[y * s.ancho + x]

describe('lazo magnético', () => {
  it('el camino mínimo une los extremos por los píxeles baratos', () => {
    const coste = new Float32Array(25).fill(10)
    for (let i = 0; i < 5; i++) coste[i] = coste[i * 5 + 4] = 0.1
    const camino = caminoMinimo(coste, 5, 5, 0, 24)!
    expect([camino[0], camino[camino.length - 1]]).toEqual([0, 24])
    expect(camino.every((i) => i < 5 || i % 5 === 4)).toBe(true)
  })

  it('sigue un borde curvo con un error de pocos píxeles', () => {
    const r = 60
    const img = imagen(160, 160, (x, y) => Math.hypot(x - 80, y - 80) <= r)
    const punto = (g: number, k = r) => ({ x: 80 + k * Math.cos(g), y: 80 + k * Math.sin(g) })
    // El puntero pasa 4 px por fuera del borde.
    const recorrido = Array.from({ length: 10 }, (_, i) => punto(((i + 1) / 10) * (Math.PI / 2), r + 4))
    const camino = tramoMagnetico(img.data, 160, 160, punto(0), recorrido, { anchura: 10, contraste: 10 })
    const errores = camino.slice(3, -3).map((p) => Math.abs(Math.hypot(p.x - 80, p.y - 80) - r))
    expect(errores.length).toBeGreaterThan(60)
    expect(Math.max(...errores)).toBeLessThanOrEqual(1.5)
  })
})

describe('selección rápida', () => {
  it('crece por el color bajo el pincel y se detiene en el borde', () => {
    const img = imagen(200, 200, (x, y) => x > 40 && x < 160 && y > 40 && y < 160)
    const marcas = new Uint8Array(200 * 200)
    seleccionarRapida(img, { x: 100, y: 100 }, 10, marcas)
    expect(marcas.reduce((n, v) => n + (v ? 1 : 0), 0)).toBe(120 * 120)
    expect(marcas[20 * 200 + 20]).toBe(0)
  })

  it('no recorre más que su ventana', () => {
    const img = imagen(2000, 2000, () => false)
    const marcas = new Uint8Array(2000 * 2000)
    const zona = seleccionarRapida(img, { x: 1000, y: 1000 }, 10, marcas)!
    expect(Math.max(zona.ancho, zona.alto)).toBeLessThanOrEqual(640)
  })
})

describe('modificar la selección', () => {
  it('expande y contrae la cantidad pedida', () => {
    expect(limites(expandir(cuadrado(), 5)!)).toEqual({ x: 25, y: 25, ancho: 50, alto: 50 })
    expect(limites(contraer(cuadrado(), 5)!)).toEqual({ x: 35, y: 35, ancho: 30, alto: 30 })
    expect(contraer(cuadrado(), 30)).toBeNull()
  })

  it('el borde es un marco centrado en el contorno', () => {
    const b = borde(cuadrado(), 8)!
    expect(limites(b)).toEqual({ x: 26, y: 26, ancho: 48, alto: 48 })
    expect(en(b, 50, 50)).toBe(0)
    expect(en(b, 30, 50)).toBe(255)
  })

  it('suavizar redondea las esquinas y calar difumina el borde', () => {
    const s = suavizar(cuadrado(), 8)!
    expect([en(s, 30, 30), en(s, 50, 50)]).toEqual([0, 255])
    const c = calar(cuadrado(), 6)!
    expect(en(c, 30, 50)).toBeGreaterThan(60)
    expect(en(c, 30, 50)).toBeLessThan(200)
    expect(en(c, 50, 50)).toBe(255)
  })

  it('extender toma lo contiguo parecido y similar, todo lo parecido', () => {
    const img = imagen(100, 100, (x, y) => (x > 10 && x < 30 && y > 10 && y < 30) || (x > 60 && x < 80 && y > 60 && y < 80))
    const d = new Uint8Array(100 * 100)
    for (let y = 15; y < 20; y++) d.fill(255, y * 100 + 15, y * 100 + 20)
    const s = crearSeleccion(100, 100, d)!
    expect(limites(extender(img, s, 16)!)).toEqual({ x: 10, y: 10, ancho: 20, alto: 20 })
    expect(limites(similar(img, s, 16)!)).toEqual({ x: 10, y: 10, ancho: 70, alto: 70 })
  })
})
