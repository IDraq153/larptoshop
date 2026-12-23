// Se escribe el PSD y se vuelve a leer con ag-psd.
import { describe, expect, it } from 'vitest'
import { readPsd, writePsd } from 'ag-psd'
import { avisosPsd, construirPsd } from './psd.ts'
import { crearCapa } from '../capas/operaciones.ts'
import { ancla, type Trazado } from '../trazado/modelo.ts'
import type { Documento } from '../nucleo/tipos.ts'

const lienzo = (width = 16, height = 12) => ({
  width, height,
  getContext: () => ({
    getImageData: (_x: number, _y: number, w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: () => {}, drawImage: () => {}, fillRect: () => {}, clearRect: () => {},
  }),
}) as unknown as HTMLCanvasElement

const trazado: Trazado = [
  { cerrado: true, anclas: [ancla({ x: 2, y: 2 }), ancla({ x: 14, y: 2 }, undefined, { x: 15, y: 6 }), ancla({ x: 14, y: 10 }), ancla({ x: 2, y: 10 })] },
  { cerrado: true, op: 'restar', anclas: [ancla({ x: 6, y: 4 }), ancla({ x: 10, y: 4 }), ancla({ x: 10, y: 8 })] },
]

function documento(): Documento {
  const base = crearCapa({ nombre: 'Base', lienzo: lienzo(), mascaraVectorial: { trazado, activa: false, raster: { lienzo: lienzo(), x: 0, y: 0, activa: true, fondo: 0 } } })
  const forma = crearCapa({
    nombre: 'Forma', lienzo: lienzo(), recorte: true,
    forma: { trazado, relleno: { tipo: 'color', color: '#3366cc' }, contorno: { color: '#ff0000', grosor: 2, posicion: 'exterior', guiones: 'continuo', remate: 'round', union: 'bevel' } },
  })
  return { ancho: 16, alto: 12, capas: [base, forma], activaId: forma.id, trazados: [{ id: 'a', nombre: 'Mi trazado', trazado }, { id: 'b', nombre: 'Trazado en uso', trazado, enUso: true }] }
}

describe('PSD con datos vectoriales', () => {
  const doc = documento()
  const leido = readPsd(writePsd(construirPsd(doc, lienzo(), () => lienzo()), { noBackground: true }), { skipLayerImageData: true, skipCompositeImageData: true, skipThumbnail: true })
  const [base, forma] = leido.children!

  it('conserva la máscara de recorte', () => {
    expect([!!base.clipping, forma.clipping]).toEqual([false, true])
  })

  it('escribe la forma como vector con relleno, contorno y operaciones', () => {
    expect(forma.vectorMask!.paths.map((p) => [p.operation, p.knots.length, p.open])).toEqual([['combine', 4, false], ['subtract', 3, false]])
    const puntos = forma.vectorMask!.paths[0].knots[1].points
    ;[14, 2, 14, 2, 15, 6].forEach((v, i) => expect(puntos[i]).toBeCloseTo(v, 3))
    expect(forma.vectorFill).toMatchObject({ type: 'color', color: { r: 51, g: 102, b: 204 } })
    expect(forma.vectorStroke).toMatchObject({ strokeEnabled: true, fillEnabled: true, lineAlignment: 'outside', lineJoinType: 'bevel', lineWidth: { value: 2 } })
  })

  it('escribe la máscara vectorial y los trazados del documento', () => {
    expect(base.vectorMask!.disable).toBe(true)
    expect(leido.imageResources!.savedPaths!.map((p) => [p.name, p.paths.length])).toEqual([['Mi trazado', 2]])
    expect(leido.imageResources!.workPath!.paths).toHaveLength(2)
  })

  it('avisa de lo que va como píxeles', () => {
    const d = documento()
    const [b, f] = d.capas
    expect(avisosPsd(d).join(' ')).toMatch(/como vector/)
    expect(avisosPsd({ ...d, capas: [b, { ...f, forma: { ...f.forma!, contorno: { ...f.forma!.contorno!, guiones: 'puntos' } } }] }).join(' ')).toMatch(/como píxeles/)
  })
})
