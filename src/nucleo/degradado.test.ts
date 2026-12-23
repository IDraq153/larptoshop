import { describe, expect, it } from 'vitest'
import {
  anadirParada, cambiarParada, pintarDegradado, posicion, PREAJUSTES_DEGRADADO, quitarParada, tabla, TRAMOS,
} from './degradado.ts'
import { hsbARgb, leerHex, rgbAHsb } from './color.ts'
import { validarMuestras } from './muestras.ts'

const a = { x: 0, y: 0 }, b = { x: 10, y: 0 }

describe('formas de degradado', () => {
  it('lineal, reflejado, radial y diamante', () => {
    expect([posicion('lineal', a, b, 5, 7), posicion('lineal', a, b, -5, 0), posicion('lineal', a, b, 30, 0)]).toEqual([0.5, 0, 1])
    expect(posicion('reflejado', a, b, -5, 0)).toBe(0.5)
    expect(posicion('radial', a, b, 3, 4)).toBe(0.5)
    expect(posicion('diamante', a, b, 3, 4)).toBeCloseTo(0.7)
    expect(posicion('diamante', a, b, -3, -4)).toBeCloseTo(0.7)
  })

  it('angular da una vuelta antihoraria desde la línea', () => {
    expect(posicion('angular', a, b, 5, 0)).toBe(0)
    expect(posicion('angular', a, b, 0, -5)).toBeCloseTo(0.25)
    expect(posicion('angular', a, b, -5, 0)).toBeCloseTo(0.5)
    expect(posicion('angular', a, b, 0, 5)).toBeCloseTo(0.75)
  })
})

describe('paradas', () => {
  const [frontalAFondo, frontalATransparente] = PREAJUSTES_DEGRADADO
  const en = (t: Float32Array, p: number) => Array.from(t.slice(Math.round(p * (TRAMOS - 1)) * 4, Math.round(p * (TRAMOS - 1)) * 4 + 4)).map(Math.round)

  it('interpola color y opacidad, y se puede invertir', () => {
    expect(en(tabla(frontalAFondo, '#000000', '#ff0000'), 1)).toEqual([255, 0, 0, 255])
    expect(en(tabla(frontalAFondo, '#000000', '#ff0000', true), 1)).toEqual([0, 0, 0, 255])
    expect(en(tabla(frontalATransparente, '#00ff00', '#ffffff'), 0.5)).toEqual([0, 255, 0, 127])
    expect(en(tabla(frontalATransparente, '#00ff00', '#ffffff', false, false), 1)).toEqual([0, 255, 0, 255])
  })

  it('hay al menos doce preajustes', () => {
    expect(PREAJUSTES_DEGRADADO.length).toBeGreaterThanOrEqual(12)
  })

  it('añadir toma el valor de ese punto; mover se limita; quitar deja dos', () => {
    const { degradado, indice } = anadirParada(frontalAFondo, 'colores', 0.5, '#000000', '#ffffff')
    expect(degradado.colores[indice]).toEqual({ pos: 0.5, color: '#808080' })
    expect(cambiarParada(degradado, 'colores', indice, { pos: 3 }).colores[indice].pos).toBe(1)
    const sin = quitarParada(degradado, 'colores', indice)
    expect(sin.colores).toHaveLength(2)
    expect(quitarParada(sin, 'colores', 0)).toBe(sin)
    expect(anadirParada(frontalATransparente, 'opacidades', 0.25).degradado.opacidades[2].alfa).toBe(0.75)
  })

  it('el tramado varía como mucho un nivel y sin él es exacto', () => {
    const pintar = (tramado: boolean) => {
      const datos = new Uint8ClampedArray(64 * 4)
      pintarDegradado(datos, 64, 1, 'lineal', a, { x: 640, y: 0 }, tabla(frontalAFondo, '#000000', '#808080'), tramado)
      return datos
    }
    const liso = pintar(false), trama = pintar(true)
    expect(trama).not.toEqual(liso)
    expect(Math.max(...liso.map((v, i) => Math.abs(v - trama[i])))).toBeLessThanOrEqual(1)
  })
})

describe('color HSB', () => {
  it('convierte en los dos sentidos', () => {
    expect(hsbARgb({ h: 0, s: 100, b: 100 })).toEqual([255, 0, 0])
    expect(hsbARgb({ h: 120, s: 100, b: 50 })).toEqual([0, 128, 0])
    expect(hsbARgb({ h: 360, s: 0, b: 100 })).toEqual([255, 255, 255])
    expect(rgbAHsb(0, 0, 255)).toEqual({ h: 240, s: 100, b: 100 })
    expect(rgbAHsb(0, 0, 0)).toEqual({ h: 0, s: 0, b: 0 })
    for (const c of [[12, 200, 90], [255, 128, 0], [63, 63, 63], [201, 4, 77]] as const) expect(hsbARgb(rgbAHsb(c[0], c[1], c[2]))).toEqual([...c])
  })

  it('lee hexadecimales y valida las muestras guardadas', () => {
    expect([leerHex('#AbC'), leerHex('112233'), leerHex('#12'), leerHex('rojo')]).toEqual(['#aabbcc', '#112233', null, null])
    expect(validarMuestras('["#aabbcc","url(x)",3,"#AABBCC"]')).toEqual(['#aabbcc'])
    expect(validarMuestras('{')).toEqual([])
  })
})
