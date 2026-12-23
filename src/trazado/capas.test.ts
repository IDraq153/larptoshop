// Máscara de recorte y operaciones de capa con datos vectoriales.
import { describe, expect, it } from 'vitest'
import { baseDeRecorte, borrarCapas, crearCapa, crearGrupo, desplazamiento, normalizarRecortes } from '../capas/operaciones.ts'
import { ancla } from './modelo.ts'
import { destinoActual, leerDestino } from './vectores.ts'
import type { Capa, Documento } from '../nucleo/tipos.ts'

const lienzo = () => ({ width: 10, height: 10 }) as HTMLCanvasElement
const capa = (nombre: string, extra: Partial<Capa> = {}) => crearCapa({ nombre, lienzo: lienzo(), ...extra })
const doc = (...capas: Capa[]): Documento => ({ ancho: 10, alto: 10, capas, activaId: capas[capas.length - 1].id })
const trazado = [{ cerrado: true, anclas: [ancla({ x: 0, y: 0 }), ancla({ x: 4, y: 0 }), ancla({ x: 4, y: 4 })] }]

describe('máscara de recorte', () => {
  const base = capa('base'), a = capa('a', { recorte: true }), b = capa('b', { recorte: true })

  it('las recortadas seguidas comparten la primera base de debajo', () => {
    const d = doc(base, a, b)
    expect(baseDeRecorte(d.capas, b)?.id).toBe(base.id)
    expect(normalizarRecortes(d)).toBe(d)
  })

  it('suelta lo que no tiene base: la de abajo del todo, sobre un ajuste o un grupo', () => {
    expect(normalizarRecortes(doc(a, base)).capas[0].recorte).toBeUndefined()
    const ajuste = capa('ajuste', { tipo: 'ajuste' })
    expect(normalizarRecortes(doc(ajuste, a)).capas[1].recorte).toBeUndefined()
    const grupo = crearGrupo('g')
    expect(normalizarRecortes(doc(grupo, a)).capas[1].recorte).toBeUndefined()
  })

  it('al borrar la base se liberan las recortadas', () => {
    const otra = capa('otra')
    const d = borrarCapas(doc(otra, base, a, b), [base.id])
    expect(d.capas.map((c) => !!c.recorte)).toEqual([false, false, false])
    expect(borrarCapas(doc(base, a, b), [a.id]).capas[1].recorte).toBe(true)
  })
})

describe('datos vectoriales de una capa', () => {
  it('se mueven con ella', () => {
    const forma = capa('f', { forma: { trazado, relleno: { tipo: 'color', color: '#000000' }, contorno: null } })
    const r = desplazamiento(forma, 3, 2)
    expect(r.forma!.trazado[0].anclas[1]).toMatchObject({ x: 7, y: 2 })
  })

  it('el trazado elegido manda sobre el de la capa activa', () => {
    const forma = capa('f', { forma: { trazado, relleno: { tipo: 'ninguno' }, contorno: null } })
    const d = doc(forma)
    expect(destinoActual(d)).toEqual({ tipo: 'forma', capaId: forma.id })
    const con: Documento = { ...d, trazados: [{ id: 't', nombre: 'T', trazado: [] }], trazadoActivo: 't' }
    expect(destinoActual(con)).toEqual({ tipo: 'trazado', id: 't' })
    expect(leerDestino(con, destinoActual(con))).toEqual([])
    expect(destinoActual(doc(capa('x')))).toBeNull()
  })
})
