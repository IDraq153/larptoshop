import { beforeAll, describe, expect, it } from 'vitest'
import { alfaAGris, grisAAlfa, grisDeColor, zonaDeMascaraNueva } from './mascara.ts'
import { conDestino, crearCapa, desplazamiento, duplicarCapa } from './operaciones.ts'
import { recortarDocumento } from '../imagen/operaciones.ts'
import { Editor } from '../nucleo/editor.ts'
import type { Documento, Mascara } from '../nucleo/tipos.ts'

const lienzo = (width = 10, height = 10) => ({ width, height }) as HTMLCanvasElement
const mascara: Mascara = { lienzo: lienzo(), x: 0, y: 0, activa: true, fondo: 0 }

function documento(): Documento {
  const capa = crearCapa({
    nombre: 'a', lienzo: lienzo(), mascara,
    texto: { contenido: 'x', fuente: 'Arial', tamano: 10, color: '#000000', negrita: false, cursiva: false },
  })
  return { ancho: 10, alto: 10, capas: [capa], activaId: capa.id }
}

describe('máscaras', () => {
  it('convierte colores a gris', () => {
    expect([grisDeColor('#000000'), grisDeColor('#ffffff'), grisDeColor('#ff0000'), grisDeColor('#808080')]).toEqual([0, 255, 76, 128])
  })

  it('pasa de alfa a gris y vuelve sin pérdidas', () => {
    const datos = new Uint8ClampedArray(256 * 4)
    for (let v = 0; v < 256; v++) datos.set([255, 255, 255, v], v * 4)
    const copia = new Uint8ClampedArray(datos)
    alfaAGris(datos)
    expect([...datos.subarray(400, 404)]).toEqual([100, 100, 100, 255])
    expect(grisAAlfa(datos)).toEqual(copia)
  })

  it('una máscara nueva cubre el documento y la capa', () => {
    const capa = crearCapa({ nombre: 'a', lienzo: lienzo(4, 4), x: -2, y: 8 })
    expect(zonaDeMascaraNueva({ ancho: 10, alto: 10, capas: [capa], activaId: capa.id }, capa)).toEqual({ x: -2, y: 0, ancho: 12, alto: 12 })
  })

  it('acompaña a la capa al mover, recortar y duplicar', () => {
    const doc = documento()
    expect(desplazamiento(doc.capas[0], 3, -1)).toMatchObject({ x: 3, y: -1, mascara: { x: 3, y: -1 } })
    expect(recortarDocumento(doc, { x: 2, y: 4, ancho: 5, alto: 5 }).capas[0]).toMatchObject({ x: -2, y: -4, mascara: { x: -2, y: -4 } })
    expect(duplicarCapa(doc, doc.activaId).capas[1].mascara).toBe(mascara)
  })

  it('pintar en la máscara no convierte el texto; pintar en los píxeles sí', () => {
    const doc = documento()
    const destino = { lienzo: lienzo(), x: 1, y: 1 }
    const enMascara = conDestino(doc, doc.capas[0], destino, true).capas[0]
    expect(enMascara.texto).toBeDefined()
    expect(enMascara.lienzo).toBe(doc.capas[0].lienzo)
    expect(enMascara.mascara).toMatchObject({ lienzo: destino.lienzo, x: 1, activa: true })
    expect(conDestino(doc, doc.capas[0], destino, false).capas[0].texto).toBeUndefined()
  })
})

describe('máscaras en el editor', () => {
  beforeAll(() => {
    // El editor solo necesita que exista un lienzo; estas pruebas no leen píxeles.
    const g = new Proxy({} as Record<string, unknown>, { get: (o, k) => o[k as string] ?? (() => {}) })
    globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => g }) } as unknown as Document
  })

  it('elige entre píxeles y máscara, la desactiva, la borra y lo deshace', () => {
    const editor = new Editor()
    editor.reemplazarDocumento(documento(), 'Prueba')
    const id = editor.capaActiva.id
    expect(editor.mascaraObjetivo).toBeUndefined()
    editor.elegirObjetivo(id, true)
    expect(editor.mascaraObjetivo).toBe(mascara)
    expect(editor.hayCambios).toBe(false)

    editor.alternarMascara()
    expect(editor.capaActiva.mascara!.activa).toBe(false)
    expect(editor.hayCambios).toBe(true)
    editor.alternarMascara()
    expect(editor.hayCambios).toBe(false)

    editor.borrarMascara()
    expect(editor.capaActiva.mascara).toBeUndefined()
    expect(editor.mascaraObjetivo).toBeUndefined()
    expect(editor.hayCambios).toBe(true)
    editor.deshacer()
    expect(editor.capaActiva.mascara).toEqual(mascara)
  })

  it('el historial cuenta la memoria de las máscaras', () => {
    const editor = new Editor()
    editor.reemplazarDocumento(documento(), 'Prueba')
    const antes = editor.historial.bytes
    const otra = { ...mascara, lienzo: lienzo(100, 100) }
    editor.cambiarCapa(editor.capaActiva.id, { mascara: otra }, 'Otra máscara')
    expect(editor.historial.bytes - antes).toBe(100 * 100 * 4)
  })

  it('un cambio de modo es un paso y deja cambios sin guardar', () => {
    const editor = new Editor()
    const pasos = editor.historial.pasos.length
    editor.cambiarCapa(editor.capaActiva.id, { modo: 'multiply' }, 'Modo de fusión')
    expect(editor.historial.pasos.length).toBe(pasos + 1)
    expect(editor.hayCambios).toBe(true)
    editor.marcarGuardado()
    expect(editor.hayCambios).toBe(false)
  })
})
