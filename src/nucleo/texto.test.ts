import { describe, expect, it } from 'vitest'
import { desdeAncla, fuenteDeSistema, maquetar } from './texto.ts'
import type { DatosTexto } from './tipos.ts'

const base: DatosTexto = { contenido: 'aaaa\nbb', fuente: 'Arial', tamano: 10, color: '#000000', negrita: false, cursiva: false }
/** Cada letra mide 10. */
const medir = (t: string) => t.length * 10

describe('maquetación', () => {
  it('texto de punto: ancho de la línea mayor, interlineado y alineación', () => {
    const m = maquetar(base, medir)
    expect([m.ancho, m.alto]).toEqual([40, 25])
    expect(maquetar({ ...base, alineacion: 'centro' }, medir).lineas[1].x).toBe(10)
    expect(maquetar({ ...base, alineacion: 'derecha' }, medir).lineas[1].x).toBe(20)
    expect(maquetar({ ...base, interlineado: 30 }, medir).lineas[1].y).toBe(30)
  })

  it('espaciado y escala horizontal cambian el ancho', () => {
    expect(maquetar({ ...base, espaciado: 500 }, medir).ancho).toBe(60)
    expect(maquetar({ ...base, escalaH: 50 }, medir).ancho).toBe(20)
  })

  it('párrafo: ajusta por palabras, corta las largas y oculta lo que no cabe', () => {
    const d = { ...base, contenido: 'uno dos tres abcdefghij', caja: { ancho: 70, alto: 1000 } }
    expect(maquetar(d, medir).lineas.map((l) => l.texto)).toEqual(['uno dos', 'tres', 'abcdefg', 'hij'])
    expect(maquetar({ ...d, caja: { ancho: 70, alto: 26 } }, medir).lineas).toHaveLength(2)
    expect(maquetar(d, medir)).toMatchObject({ ancho: 70, alto: 1000 })
  })

  it('justifica repartiendo el hueco, menos en la última línea', () => {
    const [primera, segunda] = maquetar({ ...base, contenido: 'a b c d', alineacion: 'justificada', caja: { ancho: 60, alto: 100 } }, medir).lineas
    expect([primera.texto, primera.extra, primera.largo]).toEqual(['a b c', 5, 60])
    expect(segunda.extra).toBe(0)
  })

  it('vertical: columnas de derecha a izquierda', () => {
    const m = maquetar({ ...base, vertical: true }, medir)
    expect([m.ancho, m.alto]).toEqual([25, 40])
    expect(m.lineas[0].x).toBeGreaterThan(m.lineas[1].x)
    expect(maquetar({ ...base, vertical: true, alineacion: 'derecha' }, medir).lineas[1].y).toBe(20)
  })

  it('el anclaje depende de la alineación', () => {
    expect(desdeAncla({ ...base, alineacion: 'centro' }, 40, 20)).toEqual({ x: -20, y: 0 })
    expect(desdeAncla({ ...base, vertical: true, alineacion: 'derecha' }, 40, 20)).toEqual({ x: -40, y: -20 })
    expect(desdeAncla({ ...base, alineacion: 'derecha', caja: { ancho: 1, alto: 1 } }, 40, 20)).toEqual({ x: 0, y: 0 })
  })

  it('el nombre de una fuente del sistema no puede romper el CSS', () => {
    expect(fuenteDeSistema("Mi 'fuente'; }")).toBe("'Mi fuente ', sans-serif")
  })
})
