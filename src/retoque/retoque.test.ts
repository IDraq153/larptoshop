import { describe, expect, it } from 'vitest'
import { corregir } from './corregir.ts'
import { curvaExposicion, tablaExposicion, type ModoExposicion, type Rango } from './exposicion.ts'

const RANGOS: Rango[] = ['sombras', 'medios', 'luces']
const MODOS: ModoExposicion[] = ['aclarar', 'oscurecer']

describe('curvas de aclarar y oscurecer', () => {
  it('son crecientes y van en el sentido correcto', () => {
    for (const modo of MODOS) {
      for (const rango of RANGOS) {
        const t = tablaExposicion(modo, rango, 80)
        for (let v = 1; v < 256; v++) expect(t[v]).toBeGreaterThanOrEqual(t[v - 1])
        for (let v = 0; v < 256; v++) {
          if (modo === 'aclarar') expect(t[v]).toBeGreaterThanOrEqual(v)
          else expect(t[v]).toBeLessThanOrEqual(v)
        }
      }
    }
  })

  it('sin exposición no cambian nada', () => {
    for (const modo of MODOS) for (const rango of RANGOS) for (const v of [0, 60, 128, 200, 255]) expect(curvaExposicion(v, modo, rango, 0)).toBe(v)
  })

  it('cada rango actúa sobre todo en sus tonos', () => {
    const cambio = (v: number, modo: ModoExposicion, rango: Rango) => Math.abs(curvaExposicion(v, modo, rango, 100) - v)
    for (const modo of MODOS) {
      expect(cambio(30, modo, 'sombras')).toBeGreaterThan(cambio(200, modo, 'sombras'))
      expect(cambio(200, modo, 'luces')).toBeGreaterThan(cambio(30, modo, 'luces'))
      expect(cambio(0, modo, 'medios')).toBe(0)
      expect(cambio(255, modo, 'medios')).toBe(0)
    }
  })
})

/** Degradado horizontal con la función indicada sumada encima. */
function imagen(ancho: number, alto: number, extra: (x: number, y: number) => number): Uint8ClampedArray {
  const d = new Uint8ClampedArray(ancho * alto * 4)
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      const v = 40 + x * 2 + extra(x, y)
      d.set([v, v, v, 255], (y * ancho + x) * 4)
    }
  }
  return d
}
const disco = (ancho: number, alto: number, cx: number, cy: number, r: number) =>
  Uint8Array.from({ length: ancho * alto }, (_, i) => (Math.hypot((i % ancho) - cx, Math.floor(i / ancho) - cy) <= r ? 255 : 0))

describe('pincel corrector', () => {
  const n = 64
  const mancha = imagen(n, n, (x, y) => (Math.hypot(x - 32, y - 32) <= 6 ? -90 : 0))
  const limpio = imagen(n, n, () => 0)

  it('borra una mancha adaptando el color del origen al degradado', () => {
    // El origen es otra zona del degradado, 40 niveles más clara.
    const fuente = imagen(n, n, () => 40)
    const salida = corregir(mancha, fuente, disco(n, n, 32, 32, 11), n, n)
    let peor = 0
    for (let i = 0; i < salida.length; i += 4) peor = Math.max(peor, Math.abs(salida[i] - limpio[i]))
    expect(peor).toBeLessThanOrEqual(2)
  })

  it('conserva la textura del origen', () => {
    const textura = (x: number, y: number) => ((x + y) % 2 ? 6 : -6)
    const salida = corregir(mancha, imagen(n, n, textura), disco(n, n, 32, 32, 11), n, n)
    const en = (x: number, y: number) => salida[(y * n + x) * 4] - limpio[(y * n + x) * 4]
    for (const [x, y] of [[32, 32], [30, 33], [35, 29]]) expect(Math.abs(en(x, y) - textura(x, y))).toBeLessThanOrEqual(3)
  })

  it('no toca lo que queda fuera del trazo y respeta la opacidad', () => {
    const forma = disco(n, n, 32, 32, 11)
    const media = corregir(mancha, limpio, forma, n, n, 0.5)
    for (let i = 0; i < forma.length; i++) if (!forma[i]) expect(media[i * 4]).toBe(mancha[i * 4])
    const centro = (32 * n + 32) * 4
    expect(Math.abs(media[centro] - (limpio[centro] + mancha[centro]) / 2)).toBeLessThanOrEqual(2)
  })

  it('en zonas grandes calcula la corrección reducida y sigue igualando el color', () => {
    const lado = 900
    const plano = (v: number) => {
      const d = new Uint8ClampedArray(lado * lado * 4)
      for (let i = 0; i < d.length; i += 4) d.set([v, v, v, 255], i)
      return d
    }
    const salida = corregir(plano(100), plano(160), disco(lado, lado, 450, 450, 400), lado, lado)
    expect(Math.abs(salida[(450 * lado + 450) * 4] - 100)).toBeLessThanOrEqual(1)
  })
})
