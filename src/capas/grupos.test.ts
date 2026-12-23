import { describe, expect, it } from 'vitest'
import * as ops from './operaciones.ts'
import { MAX_PROFUNDIDAD, ancestros, raices } from './arbol.ts'
import { capasACombinar, avisoCombinar } from './combinar.ts'
import type { Documento } from '../nucleo/tipos.ts'

const lienzo = {} as HTMLCanvasElement
const capa = (nombre: string) => ops.crearCapa({ nombre, lienzo })
const documento = (...nombres: string[]): Documento => {
  const capas = nombres.map(capa)
  return { ancho: 10, alto: 10, capas, activaId: capas[0].id }
}
const id = (d: Documento, nombre: string) => d.capas.find((c) => c.nombre === nombre)!.id
/** «nombre<grupo» de abajo arriba. */
const forma = (d: Documento) => d.capas.map((c) => {
  const g = d.capas.find((x) => x.id === c.padre)
  return g ? `${c.nombre}<${g.nombre}` : c.nombre
})
const agrupado = (d: Documento, nombre: string, ...hijas: string[]) =>
  ops.agrupar(d, hijas.map((h) => id(d, h)), ops.crearGrupo(nombre, lienzo))

describe('grupos', () => {
  it('agrupa y desagrupa conservando el orden', () => {
    const d = agrupado(documento('a', 'b', 'c'), 'G', 'a', 'b')
    expect(forma(d)).toEqual(['a<G', 'b<G', 'G', 'c'])
    expect(forma(ops.desagrupar(d, id(d, 'G')))).toEqual(['a', 'b', 'c'])
  })

  it('anida grupos y los ancestros salen del más cercano al más lejano', () => {
    const d = agrupado(agrupado(documento('a', 'b'), 'G', 'a'), 'H', 'G')
    expect(forma(d)).toEqual(['a<G', 'G<H', 'H', 'b'])
    expect(ancestros(d.capas, id(d, 'a')).map((c) => c.nombre)).toEqual(['G', 'H'])
    expect(raices(d.capas, [id(d, 'a'), id(d, 'H')])).toEqual([id(d, 'H')])
  })

  it('no pasa del límite de niveles', () => {
    let d = documento('a')
    let dentro = 'a'
    for (let i = 0; i < MAX_PROFUNDIDAD + 3; i++) {
      const antes = d
      d = agrupado(d, `g${i}`, dentro)
      if (d !== antes) dentro = `g${i}`
    }
    expect(ancestros(d.capas, id(d, 'a'))).toHaveLength(MAX_PROFUNDIDAD)
  })

  it('mete en un grupo y saca de él', () => {
    let d = agrupado(documento('a', 'b'), 'G', 'a')
    d = ops.moverCapas(d, [id(d, 'b')], id(d, 'G'), 'dentro')
    expect(forma(d)).toEqual(['a<G', 'b<G', 'G'])
    d = ops.moverCapas(d, [id(d, 'a')], id(d, 'G'), 'debajo')
    expect(forma(d)).toEqual(['a', 'b<G', 'G'])
  })

  it('rechaza meter un grupo dentro de sí mismo o de su contenido', () => {
    const d = agrupado(agrupado(documento('a', 'b'), 'G', 'a'), 'H', 'G')
    expect(ops.moverCapas(d, [id(d, 'H')], id(d, 'G'), 'dentro')).toBe(d)
    expect(ops.moverCapas(d, [id(d, 'H')], id(d, 'H'), 'dentro')).toBe(d)
    expect(ops.moverCapas(d, [id(d, 'H')], id(d, 'a'), 'encima')).toBe(d)
  })

  it('subir y bajar entra en los grupos desplegados, sale por los extremos y salta los plegados', () => {
    const d = agrupado(documento('a', 'b', 'c'), 'G', 'b')
    expect(forma(ops.subirBajarCapa(d, id(d, 'a'), 1))).toEqual(['a<G', 'b<G', 'G', 'c'])
    expect(forma(ops.subirBajarCapa(d, id(d, 'a'), 1, new Set([id(d, 'G')])))).toEqual(['b<G', 'G', 'a', 'c'])
    expect(forma(ops.subirBajarCapa(d, id(d, 'b'), 1))).toEqual(['a', 'G', 'b', 'c'])
  })

  it('reordena un grupo con su contenido entre sus hermanas', () => {
    const d = agrupado(documento('a', 'b', 'c'), 'G', 'b')
    expect(forma(ops.reordenarCapa(d, id(d, 'G'), 0))).toEqual(['b<G', 'G', 'a', 'c'])
  })

  it('borrar y duplicar actúan sobre todo el grupo, y siempre queda una capa', () => {
    const d = agrupado(documento('a', 'b', 'c'), 'G', 'a', 'b')
    expect(forma(ops.borrarCapa(d, id(d, 'G')))).toEqual(['c'])
    const copia = ops.duplicarCapa(d, id(d, 'G'))
    expect(copia.capas).toHaveLength(7)
    expect(new Set(copia.capas.map((c) => c.id)).size).toBe(7)
    expect(copia.capas.filter((c) => c.padre !== undefined && !copia.capas.some((g) => g.id === c.padre))).toEqual([])
    const solo = agrupado(documento('a'), 'G', 'a')
    expect(ops.borrarCapa(solo, id(solo, 'G'))).toBe(solo)
  })

  it('mover el grupo desplaza su contenido', () => {
    const d = agrupado(documento('a', 'b'), 'G', 'a')
    const m = ops.moverContenido(d, [id(d, 'G')], 3, -2)
    expect(m.capas.map((c) => [c.nombre, c.x, c.y])).toEqual([['a', 3, -2], ['G', 0, 0], ['b', 0, 0]])
  })

  it('el bloqueo y la visibilidad del grupo alcanzan a lo de dentro', () => {
    const d = agrupado(documento('a'), 'G', 'a')
    const bloqueado = ops.actualizarCapa(d, id(d, 'G'), { bloqueada: true })
    expect(ops.motivoNoEditable(bloqueado.capas[0], bloqueado.capas)).not.toBeNull()
    const oculto = ops.actualizarCapa(d, id(d, 'G'), { visible: false })
    expect(ops.motivoNoEditable(oculto.capas[0], oculto.capas)).not.toBeNull()
  })

  it('decide qué se combina y cuándo cambia el aspecto', () => {
    let d = documento('a', 'b')
    d = { ...d, activaId: id(d, 'b') }
    const r = capasACombinar(d)
    expect(typeof r).not.toBe('string')
    if (typeof r !== 'string') expect(avisoCombinar(d, r.abajo, r.arriba)).toBeNull()
    const conModo = ops.actualizarCapa(d, id(d, 'a'), { modo: 'multiply' })
    expect(avisoCombinar(conModo, conModo.capas[0], conModo.capas[1])).not.toBeNull()
    expect(capasACombinar({ ...d, activaId: id(d, 'a') })).toBeTypeOf('string')
  })
})
