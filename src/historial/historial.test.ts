import { describe, expect, it } from 'vitest'
import { Historial } from './historial.ts'

describe('Historial', () => {
  it('registra, deshace y rehace sin mutar', () => {
    const a = Historial.crear('a', 'inicio')
    const b = a.registrar('dos', 'b')
    expect(a.presente).toBe('a')
    expect(b.presente).toBe('b')
    expect(b.deshacer().presente).toBe('a')
    expect(b.deshacer().rehacer().presente).toBe('b')
    expect(a.puedeDeshacer).toBe(false)
    expect(b.puedeRehacer).toBe(false)
  })

  it('no se sale de los extremos', () => {
    const h = Historial.crear(1, 'inicio')
    expect(h.deshacer()).toBe(h)
    expect(h.rehacer()).toBe(h)
    expect(h.irA(99)).toBe(h)
  })

  it('descarta lo que se podía rehacer al registrar', () => {
    const h = Historial.crear('a', '1').registrar('2', 'b').registrar('3', 'c').irA(0).registrar('4', 'd')
    expect(h.pasos.map((p) => p.estado)).toEqual(['a', 'd'])
  })

  it('da identificadores que no se repiten', () => {
    const h = Historial.crear('a', '1').registrar('2', 'b')
    const otro = h.deshacer().registrar('3', 'c')
    expect(otro.idPresente).not.toBe(h.idPresente)
  })

  it('limita el número de pasos', () => {
    let h = Historial.crear(0, '0', { maxPasos: 3 })
    for (let i = 1; i <= 5; i++) h = h.registrar(String(i), i)
    expect(h.pasos.map((p) => p.estado)).toEqual([3, 4, 5])
    expect(h.indice).toBe(2)
  })

  it('cuenta una sola vez cada recurso compartido', () => {
    const compartido = {}
    const nuevo = {}
    const recursos = (e: object[]) => e.map((o) => [o, 100] as const)
    const h = Historial.crear<object[]>([compartido], '0', { recursos }).registrar('1', [compartido, nuevo])
    expect(h.bytes).toBe(200)
  })

  it('recorta los pasos antiguos al pasar el presupuesto de memoria', () => {
    const recursos = (e: object) => [[e, 100] as const]
    let h = Historial.crear<object>({}, '0', { presupuestoBytes: 250, recursos })
    for (let i = 1; i <= 4; i++) h = h.registrar(String(i), {})
    expect(h.pasos.map((p) => p.etiqueta)).toEqual(['3', '4'])
    expect(h.bytes).toBeLessThanOrEqual(250)
  })

  it('conserva un paso para deshacer aunque no quepa en el presupuesto', () => {
    const recursos = (e: object) => [[e, 1000] as const]
    const h = Historial.crear<object>({}, '0', { presupuestoBytes: 10, recursos }).registrar('1', {})
    expect(h.puedeDeshacer).toBe(true)
  })

  it('reemplaza el presente sin crear un paso', () => {
    const h = Historial.crear('a', '1').reemplazarPresente('z')
    expect(h.pasos).toHaveLength(1)
    expect(h.presente).toBe('z')
    expect(h.idPresente).toBe(0)
  })
})
