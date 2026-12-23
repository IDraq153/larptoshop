import { describe, expect, it } from 'vitest'
import { combinar, desplazar, invertir, limites, modoDeTeclas, seleccionarTodo } from './mascara.ts'
import { seleccionElipse, seleccionPoligono, seleccionRect } from './formas.ts'
import { contornoEnPantalla } from './contorno.ts'

const a = seleccionRect(4, 2, { x: 0, y: 0, ancho: 3, alto: 2 })!
const b = seleccionRect(4, 2, { x: 2, y: 0, ancho: 2, alto: 1 })!
const filas = (s: { datos: Uint8Array } | null) => s && [...s.datos].map((v) => (v === 255 ? 1 : v === 0 ? 0 : v)).join('')

describe('operaciones de selección', () => {
  it('reemplaza, suma, resta e interseca sin modificar las entradas', () => {
    expect(filas(a)).toBe('11101110')
    expect(filas(combinar(a, b, 'reemplazar'))).toBe('00110000')
    expect(filas(combinar(a, b, 'sumar'))).toBe('11111110')
    expect(filas(combinar(a, b, 'restar'))).toBe('11001110')
    expect(filas(combinar(a, b, 'intersecar'))).toBe('00100000')
    expect(filas(a)).toBe('11101110')
  })

  it('trata «sin selección» como null', () => {
    expect(combinar(null, a, 'sumar')).toBe(a)
    expect(combinar(null, a, 'restar')).toBeNull()
    expect(combinar(null, a, 'intersecar')).toBeNull()
    expect(combinar(a, a, 'restar')).toBeNull()
    expect(combinar(a, null, 'sumar')).toBe(a)
    expect(combinar(a, null, 'intersecar')).toBeNull()
  })

  it('invierte, incluidos los valores intermedios', () => {
    expect(filas(invertir(a))).toBe('00010001')
    expect(invertir(seleccionarTodo(3, 3))).toBeNull()
    expect([...invertir({ ancho: 1, alto: 1, datos: Uint8Array.of(100) })!.datos]).toEqual([155])
  })

  it('calcula los límites', () => {
    expect(limites(b)).toEqual({ x: 2, y: 0, ancho: 2, alto: 1 })
  })

  it('desplaza y pierde lo que sale del documento', () => {
    expect(filas(desplazar(b, -1, 1))).toBe('00000110')
    expect(filas(desplazar(a, 3, 0))).toBe('00010001')
    expect(desplazar(b, 0, -1)).toBeNull()
  })

  it('reparte las teclas de modo', () => {
    expect(modoDeTeclas('reemplazar', false, false)).toBe('reemplazar')
    expect(modoDeTeclas('restar', false, false)).toBe('restar')
    expect(modoDeTeclas('reemplazar', true, false)).toBe('sumar')
    expect(modoDeTeclas('reemplazar', false, true)).toBe('restar')
    expect(modoDeTeclas('sumar', true, true)).toBe('intersecar')
  })
})

describe('formas', () => {
  it('el rectángulo se limita al documento', () => {
    expect(filas(seleccionRect(3, 2, { x: -5, y: 1, ancho: 7, alto: 9 }))).toBe('000110')
    expect(seleccionRect(3, 2, { x: 5, y: 0, ancho: 2, alto: 2 })).toBeNull()
  })

  it('la elipse llena el centro, deja las esquinas y suaviza el borde', () => {
    const s = seleccionElipse(20, 20, { x: 0, y: 0, ancho: 20, alto: 20 })!
    expect(s.datos[10 * 20 + 10]).toBe(255)
    expect(s.datos[0]).toBe(0)
    expect(s.datos.some((v) => v > 0 && v < 255)).toBe(true)
    const area = s.datos.reduce((t, v) => t + v / 255, 0)
    expect(Math.abs(area - Math.PI * 100)).toBeLessThan(2)
  })

  it('el lazo rellena el polígono', () => {
    const s = seleccionPoligono(10, 10, [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 10 }])!
    const area = s.datos.reduce((t, v) => t + v / 255, 0)
    expect(Math.abs(area - 50)).toBeLessThan(1)
    expect(s.datos[1 * 10 + 1]).toBe(255)
    expect(s.datos[9 * 10 + 9]).toBe(0)
    expect(seleccionPoligono(10, 10, [{ x: 0, y: 0 }, { x: 5, y: 5 }])).toBeNull()
  })

  it('el contorno marca solo el borde interior, a la escala de la vista', () => {
    const s = seleccionRect(4, 4, { x: 1, y: 1, ancho: 3, alto: 3 })!
    const dibujo = (escala: number, x: number, lado: number) => {
      const b = contornoEnPantalla(s, escala, x, 0, lado, lado)
      return Array.from({ length: lado }, (_, j) => b.slice(j * lado, (j + 1) * lado).join(''))
    }
    expect(dibujo(1, 0, 4)).toEqual(['0000', '0111', '0101', '0111'])
    expect(dibujo(2, 0, 8)[4]).toBe('00100001')
    // Desplazada, lo que queda fuera de la pantalla no cuenta como borde.
    expect(dibujo(1, -2, 4)).toEqual(['0000', '1100', '0100', '1100'])
  })
})
