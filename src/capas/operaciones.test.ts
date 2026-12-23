import { describe, expect, it } from 'vitest'
import * as ops from './operaciones.ts'
import type { Documento } from '../nucleo/tipos.ts'

const lienzo = {} as HTMLCanvasElement
const capa = (nombre: string) => ops.crearCapa({ nombre, lienzo })

function documento(...nombres: string[]): Documento {
  const capas = nombres.map(capa)
  return { ancho: 10, alto: 10, capas, activaId: capas[0].id }
}
const nombres = (d: Documento) => d.capas.map((c) => c.nombre)

describe('operaciones de capas', () => {
  it('agrega encima de la activa, la activa y no muta la entrada', () => {
    const doc = documento('a', 'b')
    const nueva = capa('n')
    const res = ops.agregarCapa(doc, nueva)
    expect(nombres(res)).toEqual(['a', 'n', 'b'])
    expect(res.activaId).toBe(nueva.id)
    expect(nombres(doc)).toEqual(['a', 'b'])
  })

  it('no permite borrar la última capa', () => {
    const doc = documento('a')
    expect(ops.borrarCapa(doc, doc.capas[0].id)).toBe(doc)
  })

  it('al borrar la activa activa la de debajo', () => {
    const doc = documento('a', 'b', 'c')
    const res = ops.borrarCapa({ ...doc, activaId: doc.capas[2].id }, doc.capas[2].id)
    expect(res.activaId).toBe(doc.capas[1].id)
  })

  it('duplica compartiendo el lienzo y desbloqueada', () => {
    const base = documento('a')
    const doc = ops.actualizarCapa(base, base.activaId, { bloqueada: true, opacidad: 0.5 })
    const res = ops.duplicarCapa(doc, doc.activaId)
    expect(nombres(res)).toEqual(['a', 'a copia'])
    expect(res.capas[1]).toMatchObject({ bloqueada: false, opacidad: 0.5 })
    expect(res.capas[1].id).not.toBe(res.capas[0].id)
    expect(res.capas[1].lienzo).toBe(res.capas[0].lienzo)
  })

  it('reordena y acota el destino', () => {
    const doc = documento('a', 'b', 'c')
    expect(nombres(ops.reordenarCapa(doc, doc.capas[0].id, 99))).toEqual(['b', 'c', 'a'])
    expect(nombres(ops.reordenarCapa(doc, doc.capas[2].id, -5))).toEqual(['c', 'a', 'b'])
    expect(ops.reordenarCapa(doc, doc.capas[0].id, 0)).toBe(doc)
    expect(ops.reordenarCapa(doc, 'no-existe', 1)).toBe(doc)
  })

  it('actualiza solo la capa indicada', () => {
    const doc = documento('a', 'b')
    const res = ops.actualizarCapa(doc, doc.capas[1].id, { visible: false })
    expect(res.capas[0]).toBe(doc.capas[0])
    expect(res.capas[1].visible).toBe(false)
  })

  it('busca un nombre libre', () => {
    expect(ops.nombreLibre(documento('Capa 1', 'Capa 3'), 'Capa')).toBe('Capa 2')
  })

  it('explica por qué no se puede editar', () => {
    const c = capa('a')
    expect(ops.motivoNoEditable(c)).toBeNull()
    expect(ops.motivoNoEditable({ ...c, bloqueada: true })).toContain('candado')
    expect(ops.motivoNoEditable({ ...c, visible: false })).toContain('ojo')
  })
})
