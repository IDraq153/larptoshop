import { describe, expect, it } from 'vitest'
import {
  ESTILOS_INICIALES, aplicarEstilos, desfaseSombra, escalarEstilos, leerEstilos, limitesConEstilos, margenDeEstilos, type Estilos,
} from './estilos.ts'

const trazo = (posicion: 'exterior' | 'interior' | 'centro', tamano = 2): Estilos =>
  ({ trazo: { ...ESTILOS_INICIALES.trazo, posicion, tamano } })
const sombra = (s: Partial<typeof ESTILOS_INICIALES.sombra>): Estilos => ({ sombra: { ...ESTILOS_INICIALES.sombra, ...s } })

/** Un cuadrado azul opaco de 10×10 en (10, 10) dentro de 30×30, con sus estilos. */
function alfaYColor(e: Estilos) {
  const c = new Uint8ClampedArray(30 * 30 * 4)
  for (let y = 10; y < 20; y++) for (let x = 10; x < 20; x++) c.set([0, 0, 255, 255], (y * 30 + x) * 4)
  const salida = aplicarEstilos(c, 30, 30, { x: 0, y: 0, ancho: 30, alto: 30 }, e)
  return (x: number, y: number) => [...salida.slice((y * 30 + x) * 4, (y * 30 + x) * 4 + 4)]
}

describe('estilos de capa', () => {
  it('el ángulo indica de dónde viene la luz', () => {
    const d = desfaseSombra(sombra({ angulo: 180, distancia: 20 }).sombra!)
    expect([Math.round(d.dx), Math.round(d.dy) + 0]).toEqual([20, 0])
    const arriba = desfaseSombra(sombra({ angulo: 90, distancia: 10 }).sombra!)
    expect(Math.round(arriba.dy)).toBe(10)
  })

  it('calcula los límites que ocupan', () => {
    expect(margenDeEstilos(undefined)).toBe(0)
    const r = { x: 10, y: 10, ancho: 20, alto: 20 }
    expect(limitesConEstilos(r, {})).toEqual(r)
    for (const e of [sombra({ angulo: 180, distancia: 20, tamano: 8 }), trazo('exterior', 10), { resplandor: ESTILOS_INICIALES.resplandor }]) {
      const l = limitesConEstilos(r, e)
      const m = margenDeEstilos(e)
      expect(l).toEqual({ x: 10 - m, y: 10 - m, ancho: 20 + m * 2, alto: 20 + m * 2 })
      expect(m).toBeGreaterThan(0)
    }
    expect(margenDeEstilos(sombra({ angulo: 180, distancia: 20, tamano: 8 }))).toBeGreaterThanOrEqual(28)
  })

  it('pone el trazo fuera, dentro o a caballo del borde', () => {
    const fuera = alfaYColor(trazo('exterior'))
    expect(fuera(8, 15)).toEqual([0, 0, 0, 255])
    expect(fuera(7, 15)[3]).toBe(0)
    expect(fuera(10, 15)).toEqual([0, 0, 255, 255])
    const dentro = alfaYColor(trazo('interior'))
    expect(dentro(9, 15)[3]).toBe(0)
    expect(dentro(11, 15)).toEqual([0, 0, 0, 255])
    expect(dentro(12, 15)).toEqual([0, 0, 255, 255])
    const centro = alfaYColor(trazo('centro'))
    expect(centro(9, 15)).toEqual([0, 0, 0, 255])
    expect(centro(10, 15)).toEqual([0, 0, 0, 255])
    expect(centro(8, 15)[3]).toBe(0)
  })

  it('superpone color y proyecta la sombra hacia el lado contrario a la luz', () => {
    const color = alfaYColor({ color: { ...ESTILOS_INICIALES.color, color: '#00ff00', opacidad: 100 } })
    expect(color(15, 15)).toEqual([0, 255, 0, 255])
    const s = alfaYColor(sombra({ angulo: 180, distancia: 5, tamano: 0, opacidad: 100 }))
    expect(s(23, 15)).toEqual([0, 0, 0, 255])
    expect(s(7, 15)[3]).toBe(0)
  })

  it('escala las medidas y valida lo leído', () => {
    const e = escalarEstilos(sombra({ distancia: 20, tamano: 30 }), 0.5)
    expect([e.sombra!.distancia, e.sombra!.tamano]).toEqual([10, 15])
    expect(leerEstilos(ESTILOS_INICIALES)).toEqual(ESTILOS_INICIALES)
    expect(leerEstilos(sombra({ distancia: 9999 }))).toBeNull()
    expect(leerEstilos(sombra({ color: 'red' }))).toBeNull()
  })
})
