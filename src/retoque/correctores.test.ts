import { describe, expect, it } from 'vitest'
import { buscarZona, desplazarDatos } from './puntual.ts'
import { corregirOjo, rojez } from './ojosRojos.ts'
import { corregir } from './corregir.ts'
import { regionDeTrabajo, rellenarContenido, REGION_MAXIMA } from '../relleno/porContenido.ts'

/** Rayas verticales de periodo 8. */
function rayas(w: number, h: number): Uint8ClampedArray {
  const d = new Uint8ClampedArray(w * h * 4)
  for (let i = 0; i < w * h; i++) {
    const v = (i % w) % 8 < 4 ? 220 : 40
    d.set([v, v, v, 255], i * 4)
  }
  return d
}
function mancha(d: Uint8ClampedArray, w: number, x: number, y: number, lado: number): Uint8Array {
  const forma = new Uint8Array(d.length / 4)
  for (let j = y; j < y + lado; j++) {
    for (let i = x; i < x + lado; i++) {
      forma[j * w + i] = 255
      d.set([255, 0, 0, 255], (j * w + i) * 4)
    }
  }
  return forma
}
const errorMedio = (a: Uint8ClampedArray, b: Uint8ClampedArray, forma: Uint8Array) => {
  let s = 0, n = 0
  for (let i = 0; i < forma.length; i++) {
    if (!forma[i]) continue
    s += Math.abs(a[i * 4] - b[i * 4]) + Math.abs(a[i * 4 + 1] - b[i * 4 + 1])
    n += 2
  }
  return s / n
}

describe('corrector puntual', () => {
  it('elige una zona que encaja y borra la mancha', () => {
    const w = 80, h = 60
    const d = rayas(w, h)
    const forma = mancha(d, w, 36, 26, 8)
    const desfase = buscarZona(d, w, h, forma)!
    expect(desfase).not.toBeNull()
    // Con rayas de periodo 8, solo encaja un salto compatible con ellas.
    const salida = corregir(d, desplazarDatos(d, w, h, desfase), forma, w, h)
    expect(errorMedio(salida, rayas(w, h), forma)).toBeLessThan(40)
  })

  it('sin sitio donde buscar no devuelve nada', () => {
    const d = rayas(10, 10)
    expect(buscarZona(d, 10, 10, new Uint8Array(100).fill(255))).toBeNull()
    expect(buscarZona(d, 10, 10, new Uint8Array(100))).toBeNull()
  })
})

describe('ojos rojos', () => {
  const ojo = () => {
    const w = 60, d = new Uint8ClampedArray(w * w * 4)
    for (let i = 0; i < w * w; i++) {
      const r = Math.hypot((i % w) - 30, ((i / w) | 0) - 30)
      d.set(r < 6 ? [200, 30, 40, 255] : [90, 130, 160, 255], i * 4)
    }
    return d
  }

  it('apaga la pupila y deja el iris', () => {
    const d = ojo()
    const zona = corregirOjo(d, 60, 60, 32, 31, { pupila: 50, oscurecer: 50 })!
    const centro = (30 * 60 + 30) * 4
    expect(rojez(d[centro], d[centro + 1], d[centro + 2])).toBe(0)
    expect(d[centro]).toBeLessThan(60)
    expect(Array.from(d.slice(0, 4))).toEqual([90, 130, 160, 255])
    expect(zona.ancho).toBeLessThan(20)
  })

  it('respeta la selección y no hace nada sin rojo', () => {
    const d = ojo()
    expect(corregirOjo(d, 60, 60, 30, 30, { pupila: 50, oscurecer: 50 }, new Uint8Array(3600))).toBeNull()
    expect(d).toEqual(ojo())
    expect(corregirOjo(d, 60, 60, 2, 2, { pupila: 1, oscurecer: 50 })).toBeNull()
  })
})

describe('relleno según el contenido', () => {
  it('continúa una textura periódica y no toca lo de fuera', () => {
    const w = 96, h = 72
    const d = rayas(w, h)
    const forma = mancha(d, w, 40, 28, 16)
    const antes = new Uint8ClampedArray(d)
    let ultimo = 0
    const salida = rellenarContenido(d, w, h, forma.map((v) => (v ? 1 : 0)), (f) => { ultimo = f })
    expect(ultimo).toBeCloseTo(1)
    expect(errorMedio(salida, rayas(w, h), forma)).toBeLessThan(25)
    for (let i = 0; i < forma.length; i++) if (!forma[i]) expect(salida[i * 4]).toBe(antes[i * 4])
    expect(d).toEqual(antes)
  })

  it('avisa si no queda de dónde copiar', () => {
    expect(() => rellenarContenido(rayas(20, 20), 20, 20, new Uint8Array(400).fill(1))).toThrow(/suficiente imagen/)
  })

  it('la zona de trabajo no pasa del límite', () => {
    const r = regionDeTrabajo({ x: 1000, y: 1000, ancho: 900, alto: 900 }, 8000, 8000)
    expect(r.ancho * r.alto).toBeLessThanOrEqual(REGION_MAXIMA)
    expect(regionDeTrabajo({ x: 0, y: 0, ancho: 10, alto: 10 }, 200, 200)).toEqual({ x: 0, y: 0, ancho: 58, alto: 58 })
  })
})
