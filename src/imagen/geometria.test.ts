import { describe, expect, it } from 'vitest'
import {
  escalarMascara, escalarRect, giroDeCapa, mapearRect, opDeAngulo, recortarMascara,
  rotacionLibre, transformacionExacta, transformarMascara, type OpExacta,
} from './geometria.ts'
import { ajustarMarco, limitarAlDocumento, tiradorEn } from './marco.ts'
import type { Seleccion } from '../seleccion/mascara.ts'

// 3 × 2 con un valor distinto en cada píxel:
//   1 2 3
//   4 5 6
const m: Seleccion = { ancho: 3, alto: 2, datos: Uint8Array.of(1, 2, 3, 4, 5, 6) }
const aplicar = (op: OpExacta, s = m) => transformarMascara(s, transformacionExacta(op, s.ancho, s.alto))!

describe('rotar y voltear exactos', () => {
  it.each([
    ['derecha', 2, [4, 1, 5, 2, 6, 3]],
    ['izquierda', 2, [3, 6, 2, 5, 1, 4]],
    ['media', 3, [6, 5, 4, 3, 2, 1]],
    ['horizontal', 3, [3, 2, 1, 6, 5, 4]],
    ['vertical', 3, [4, 5, 6, 1, 2, 3]],
  ] as const)('%s', (op, ancho, datos) => {
    const r = aplicar(op)
    expect(r.ancho).toBe(ancho)
    expect([...r.datos]).toEqual([...datos])
  })

  it('ida y vuelta devuelve el original', () => {
    expect([...aplicar('izquierda', aplicar('derecha')).datos]).toEqual([...m.datos])
    expect([...aplicar('horizontal', aplicar('horizontal')).datos]).toEqual([...m.datos])
  })

  it('coloca las capas desplazadas en su nuevo sitio', () => {
    const capa = { x: 1, y: 0, ancho: 2, alto: 1 }
    expect(mapearRect(transformacionExacta('derecha', 3, 2).matriz, capa)).toEqual({ x: 1, y: 1, ancho: 1, alto: 2 })
    expect(mapearRect(transformacionExacta('horizontal', 10, 5).matriz, capa)).toEqual({ x: 7, y: 0, ancho: 2, alto: 1 })
    expect(mapearRect(transformacionExacta('media', 10, 5).matriz, capa)).toEqual({ x: 7, y: 4, ancho: 2, alto: 1 })
  })

  it('girar una capa sobre su centro no deriva al deshacer el giro', () => {
    const capa = { x: 7, y: 3, ancho: 10, alto: 5 }
    expect(giroDeCapa(giroDeCapa(capa))).toEqual(capa)
  })
})

describe('ángulo libre', () => {
  it('reconoce los múltiplos de 90°', () => {
    expect([opDeAngulo(90), opDeAngulo(-90), opDeAngulo(540), opDeAngulo(360), opDeAngulo(45)])
      .toEqual(['derecha', 'izquierda', 'media', 'nada', null])
  })

  it('el lienzo crece hasta contener las cuatro esquinas', () => {
    const t = rotacionLibre(45, 100, 100)
    expect([t.ancho, t.alto]).toEqual([142, 142])
    const r = mapearRect(t.matriz, { x: 0, y: 0, ancho: 100, alto: 100 })
    expect(r.x).toBeGreaterThanOrEqual(0)
    expect(r.x + r.ancho).toBeLessThanOrEqual(142)
    const [a, b, c, d, e, f] = t.matriz
    // El centro sigue en el centro.
    expect([a * 50 + c * 50 + e, b * 50 + d * 50 + f].map(Math.round)).toEqual([71, 71])
  })
})

describe('recortar y redimensionar', () => {
  it('recorta la máscara', () => {
    expect([...recortarMascara(m, { x: 1, y: 0, ancho: 2, alto: 2 })!.datos]).toEqual([2, 3, 5, 6])
    expect(recortarMascara({ ancho: 2, alto: 1, datos: Uint8Array.of(255, 0) }, { x: 1, y: 0, ancho: 1, alto: 1 })).toBeNull()
  })

  it('escala la máscara sin suavizar', () => {
    const r = escalarMascara({ ancho: 2, alto: 1, datos: Uint8Array.of(10, 20) }, 4, 2, false)!
    expect([...r.datos]).toEqual([10, 10, 20, 20, 10, 10, 20, 20])
  })

  it('escalar capas contiguas no deja huecos', () => {
    const a = escalarRect({ x: 0, y: 0, ancho: 3, alto: 3 }, 0.5, 0.5)
    const b = escalarRect({ x: 3, y: 0, ancho: 3, alto: 3 }, 0.5, 0.5)
    expect(a.x + a.ancho).toBe(b.x)
    expect(escalarRect({ x: 5, y: 5, ancho: 1, alto: 1 }, 0.01, 0.01).ancho).toBe(1)
  })
})

describe('marco de recorte', () => {
  const marco = { x: 10, y: 10, ancho: 50, alto: 40 }

  it('encuentra tiradores e interior', () => {
    expect(tiradorEn(marco, { x: 11, y: 9 }, 6)).toBe('no')
    expect(tiradorEn(marco, { x: 60, y: 30 }, 6)).toBe('e')
    expect(tiradorEn(marco, { x: 30, y: 25 }, 6)).toBe('mover')
    expect(tiradorEn(marco, { x: 90, y: 90 }, 6)).toBeNull()
  })

  it('ajusta sin salirse ni invertirse', () => {
    expect(ajustarMarco(marco, 'se', 500, 500, 100, 80)).toEqual({ x: 10, y: 10, ancho: 90, alto: 70 })
    expect(ajustarMarco(marco, 'o', 500, 0, 100, 80)).toEqual({ x: 59, y: 10, ancho: 1, alto: 40 })
    expect(ajustarMarco(marco, 'mover', -100, 100, 100, 80)).toEqual({ x: 0, y: 40, ancho: 50, alto: 40 })
  })

  it('limita un marco nuevo al documento', () => {
    expect(limitarAlDocumento({ x: -5, y: 70, ancho: 20, alto: 30 }, 100, 80)).toEqual({ x: 0, y: 70, ancho: 15, alto: 10 })
    expect(limitarAlDocumento({ x: 200, y: 0, ancho: 20, alto: 30 }, 100, 80)).toBeNull()
  })
})
