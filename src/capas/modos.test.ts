import { describe, expect, it } from 'vitest'
import { readPsd, writePsd } from 'ag-psd'
import { esModo, GRUPOS_MODOS, LISTA_MODOS, MODOS } from './modos.ts'
import { capaPsd, construirPsd } from '../archivo/psd.ts'
import { crearCapa } from './operaciones.ts'

const lienzo = { width: 4, height: 3 } as HTMLCanvasElement
const pixeles = { width: 4, height: 3, data: new Uint8ClampedArray(48).fill(200) }

describe('modos de fusión', () => {
  it('están los 16 pedidos, con nombre, grupo y sin equivalencias repetidas', () => {
    expect(LISTA_MODOS.map((m) => MODOS[m].nombre)).toEqual([
      'Normal', 'Oscurecer', 'Multiplicar', 'Subexponer color', 'Aclarar', 'Pantalla', 'Sobreexponer color', 'Superponer',
      'Luz suave', 'Luz fuerte', 'Diferencia', 'Exclusión', 'Tono', 'Saturación', 'Color', 'Luminosidad',
    ])
    expect(new Set(LISTA_MODOS.map((m) => MODOS[m].canvas)).size).toBe(16)
    expect(new Set(LISTA_MODOS.map((m) => MODOS[m].psd)).size).toBe(16)
    expect(GRUPOS_MODOS).toContain('Contraste')
    expect(esModo('multiply')).toBe(true)
    expect(esModo('constructor')).toBe(false)
  })

  it('cada uno usa el nombre de Canvas que le corresponde', () => {
    for (const m of LISTA_MODOS) expect(MODOS[m].canvas).toBe(m === 'normal' ? 'source-over' : m)
  })

  it('cada uno sobrevive a escribir y releer un PSD', () => {
    const capas = LISTA_MODOS.map((modo) => {
      const { canvas: _, ...capa } = capaPsd(crearCapa({ nombre: modo, lienzo, modo }))
      return { ...capa, imageData: pixeles }
    })
    const leido = readPsd(writePsd({ width: 4, height: 3, children: capas }, { noBackground: true }), {
      useImageData: true, skipCompositeImageData: true, skipThumbnail: true,
    })
    expect(leido.children!.map((c) => c.blendMode)).toEqual(LISTA_MODOS.map((m) => MODOS[m].psd))
  })

  it('traduce posición, opacidad, visibilidad, bloqueo y máscara', () => {
    const capa = crearCapa({
      nombre: 'a', lienzo, x: -1, y: 2, opacidad: 0.4, visible: false, bloqueada: true,
      mascara: { lienzo, x: 3, y: 4, activa: false, fondo: 0 },
    })
    const psd = construirPsd({ ancho: 9, alto: 9, capas: [capa], activaId: capa.id }, lienzo, () => lienzo)
    expect(psd.children![0]).toMatchObject({
      name: 'a', left: -1, top: 2, right: 3, bottom: 5, opacity: 0.4, hidden: true, transparencyProtected: true,
      mask: { left: 3, top: 4, right: 7, bottom: 7, defaultColor: 0, disabled: true },
    })
  })
})
