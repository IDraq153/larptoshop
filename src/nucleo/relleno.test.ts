import { describe, expect, it } from 'vitest'
import { coberturaSuave, pintarRelleno, regionSimilar, type ImagenRgba } from './relleno.ts'

/** Crea una imagen a partir de filas de letras. */
function imagen(filas: string[], colores: Record<string, number[]>): ImagenRgba {
  return {
    width: filas[0].length,
    height: filas.length,
    data: new Uint8ClampedArray(filas.join('').split('').flatMap((l) => colores[l])),
  }
}
const colores = {
  n: [0, 0, 0, 255],
  g: [20, 20, 20, 255],
  b: [255, 255, 255, 255],
  t: [0, 0, 0, 0],
  u: [200, 10, 10, 0],
}
const filas = (m: Uint8Array, ancho: number) =>
  Array.from({ length: m.length / ancho }, (_, y) => Array.from(m.slice(y * ancho, (y + 1) * ancho)).join(''))

describe('regionSimilar', () => {
  const barrera = imagen(['nnbnn', 'nnbnn', 'nnbnn'], colores)

  it('contiguo no cruza una barrera', () => {
    expect(filas(regionSimilar(barrera, 0, 0, 0, true), 5)).toEqual(['11000', '11000', '11000'])
  })

  it('no contiguo selecciona todos los parecidos', () => {
    expect(filas(regionSimilar(barrera, 0, 0, 0, false), 5)).toEqual(['11011', '11011', '11011'])
  })

  it('no salta en diagonal ni se sale de la fila', () => {
    expect(filas(regionSimilar(imagen(['nbb', 'bnb', 'bbn'], colores), 0, 0, 0, true), 3)).toEqual(['100', '000', '000'])
    expect(filas(regionSimilar(imagen(['bbn', 'nbb'], colores), 2, 0, 0, true), 3)).toEqual(['001', '000'])
  })

  it('rodea obstáculos hacia arriba y hacia abajo', () => {
    const u = imagen(['nbn', 'nbn', 'nnn'], colores)
    expect(filas(regionSimilar(u, 2, 0, 0, true), 3)).toEqual(['101', '101', '111'])
  })

  it('respeta la tolerancia', () => {
    const img = imagen(['ng'], colores)
    expect(Array.from(regionSimilar(img, 0, 0, 19, true))).toEqual([1, 0])
    expect(Array.from(regionSimilar(img, 0, 0, 20, true))).toEqual([1, 1])
  })

  it('trata igual los píxeles totalmente transparentes', () => {
    expect(Array.from(regionSimilar(imagen(['tun'], colores), 0, 0, 0, true))).toEqual([1, 1, 0])
  })

  it('devuelve una máscara vacía fuera de la imagen', () => {
    expect(regionSimilar(barrera, -1, 0, 255, true).some(Boolean)).toBe(false)
    expect(regionSimilar(barrera, 5, 0, 255, false).some(Boolean)).toBe(false)
  })
})

describe('cobertura suave del cubo', () => {
  const fila = (...grises: number[]) => ({
    data: Uint8ClampedArray.from(grises.flatMap((v) => [v, v, v, 255])),
    width: grises.length,
    height: 1,
  })
  const cobertura = (img: ReturnType<typeof fila>, x = 0) =>
    [...coberturaSuave(img, regionSimilar(img, x, 0, 32, true), x, 0)]

  it('reparte los píxeles del borde suavizado y no toca el contorno', () => {
    expect(cobertura(fila(255, 255, 191, 64, 0, 0))).toEqual([255, 255, 191, 64, 0, 0])
  })

  it('no invade un borde sin suavizar', () => {
    expect(cobertura(fila(255, 255, 0, 0, 255))).toEqual([255, 255, 0, 0, 0])
    expect(cobertura(fila(255, 200, 200, 0))).toEqual([255, 0, 0, 0])
  })

  it('al pintar sustituye la parte de color de la semilla', () => {
    const img = fila(255, 127, 0)
    const destino = new Uint8ClampedArray(img.data)
    const c = coberturaSuave(img, regionSimilar(img, 0, 0, 32, true), 0, 0)
    pintarRelleno(destino, c, [255, 0, 0], [255, 255, 255, 255])
    // El borde gris pasa a ser una mezcla de rojo y negro, sin restos de blanco.
    expect([...destino]).toEqual([255, 0, 0, 255, 127, 0, 0, 255, 0, 0, 0, 255])
  })

  it('rellena por debajo de un trazo sobre transparente', () => {
    const data = Uint8ClampedArray.from([0, 0, 0, 0, 0, 0, 0, 128, 0, 0, 0, 255])
    const img = { data, width: 3, height: 1 }
    const c = coberturaSuave(img, regionSimilar(img, 0, 0, 32, true), 0, 0)
    const destino = new Uint8ClampedArray(data)
    pintarRelleno(destino, c, [255, 0, 0], [0, 0, 0, 0])
    expect([...destino.slice(4, 8)]).toEqual([127, 0, 0, 255])
  })

  it('la selección limita el relleno', () => {
    const destino = Uint8ClampedArray.from([0, 0, 0, 255, 0, 0, 0, 255])
    pintarRelleno(destino, Uint8Array.of(255, 255), [255, 0, 0], null, Uint8Array.of(0, 255))
    expect([...destino]).toEqual([0, 0, 0, 255, 255, 0, 0, 255])
  })
})
