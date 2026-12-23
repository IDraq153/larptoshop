import { describe, expect, it } from 'vitest'
import { aplicarH, deformar, esConvexo, homografia, invertirH, type Cuad } from './homografia.ts'
import { arrastrarEsquinas, cuadDe, inicial, transformacionDe } from './transformacion.ts'
import { ajustarAPunto, ajustarRect, alinear, distribuir, objetivosDe } from './alinear.ts'
import { anguloDeEnderezado, marcoEnderezado, matrizDeRecorte, ordenarEsquinas } from './recorte.ts'
import { aDocumento, aPantalla } from '../nucleo/vista.ts'

const cuadrado: Cuad = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }]
const trapecio: Cuad = [{ x: 20, y: 0 }, { x: 80, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }]

describe('homografía', () => {
  it('lleva las cuatro esquinas a su sitio y la inversa las devuelve', () => {
    const h = homografia(cuadrado, trapecio)!
    cuadrado.forEach((p, i) => {
      const q = aplicarH(h, p)
      expect(q.x).toBeCloseTo(trapecio[i].x, 6)
      expect(q.y).toBeCloseTo(trapecio[i].y, 6)
      expect(aplicarH(invertirH(h), q).x).toBeCloseTo(p.x, 6)
    })
  })

  it('rechaza cuadriláteros cruzados', () => {
    expect(esConvexo(trapecio)).toBe(true)
    expect(esConvexo([cuadrado[0], cuadrado[2], cuadrado[1], cuadrado[3]])).toBe(false)
  })

  it('deforma sin dejar costuras dentro del cuadrilátero', () => {
    const data = new Uint8ClampedArray(100 * 100 * 4).fill(255)
    const h = homografia(cuadrado, trapecio)!
    const salida = deformar({ data, width: 100, height: 100 }, invertirH(h), 100, 100)
    for (let y = 2; y < 98; y++) expect(salida[(y * 100 + 50) * 4 + 3]).toBe(255)
    expect(salida[(2 * 100 + 2) * 4 + 3]).toBe(0)
  })
})

describe('sesgar y distorsionar', () => {
  const r = { x: 0, y: 0, ancho: 100, alto: 50 }

  it('sesgar un lado mueve sus dos esquinas y sigue siendo afín', () => {
    const t = arrastrarEsquinas(r, inicial(r), { hx: 0, hy: -1 }, { x: 50, y: 0 }, { x: 70, y: 0 }, 'sesgar')
    expect(cuadDe(r, t).map((p) => [Math.round(p.x), Math.round(p.y)])).toEqual([[20, 0], [120, 0], [100, 50], [0, 50]])
    expect(transformacionDe(r, t)).toHaveProperty('afin')
  })

  it('distorsionar una esquina da una proyección', () => {
    const t = arrastrarEsquinas(r, inicial(r), { hx: -1, hy: -1 }, { x: 0, y: 0 }, { x: -10, y: -20 }, 'distorsionar')
    expect(cuadDe(r, t)[0]).toEqual({ x: -10, y: -20 })
    expect(cuadDe(r, t)[2]).toEqual({ x: 100, y: 50 })
    expect(transformacionDe(r, t)).toHaveProperty('h')
  })
})

describe('vista girada', () => {
  it('documento a pantalla y vuelta', () => {
    const v = { escala: 1.7, x: 40, y: -12, angulo: 33 }
    for (const p of [{ x: 0, y: 0 }, { x: 123.5, y: 7 }, { x: -50, y: 900 }]) {
      const q = aDocumento(v, aPantalla(v, p))
      expect(q.x).toBeCloseTo(p.x, 8)
      expect(q.y).toBeCloseTo(p.y, 8)
    }
  })

  it('90 grados giran en el sentido de las agujas del reloj', () => {
    const q = aPantalla({ escala: 1, x: 0, y: 0, angulo: 90 }, { x: 10, y: 0 })
    expect(q.x).toBeCloseTo(0, 8)
    expect(q.y).toBeCloseTo(10, 8)
  })
})

describe('ajuste magnético y alineación', () => {
  const objetivos = objetivosDe([{ x: 0, y: 0, ancho: 200, alto: 100 }], { x: [37], y: [] })

  it('pega bordes y centros dentro de la tolerancia', () => {
    expect(ajustarRect({ x: 3, y: 41, ancho: 20, alto: 20 }, objetivos, 6)).toMatchObject({ dx: -3, dy: -1, lineaX: 0, lineaY: 50 })
    expect(ajustarRect({ x: 60, y: 20, ancho: 10, alto: 10 }, objetivos, 6)).toMatchObject({ dx: 0, dy: 0, lineaX: null, lineaY: null })
    expect(ajustarAPunto({ x: 40, y: 98 }, objetivos, 6)).toEqual({ x: 37, y: 100 })
  })

  it('alinea y distribuye', () => {
    const rects = [{ x: 0, y: 0, ancho: 10, alto: 10 }, { x: 15, y: 30, ancho: 10, alto: 10 }, { x: 90, y: 5, ancho: 10, alto: 10 }]
    expect(alinear(rects, { x: 0, y: 0, ancho: 100, alto: 40 }, 'abajo').map((d) => d.y)).toEqual([30, 0, 25])
    expect(distribuir(rects, 'h').map((d) => d.x)).toEqual([0, 30, 0])
  })
})

describe('recorte', () => {
  it('endereza hacia el eje más cercano y sin esquinas vacías', () => {
    expect(anguloDeEnderezado({ x: 0, y: 0 }, { x: 100, y: 10 })).toBeCloseTo(5.71, 2)
    expect(anguloDeEnderezado({ x: 0, y: 0 }, { x: 10, y: 100 })).toBeCloseTo(-5.71, 2)
    const m = marcoEnderezado(400, 200, 10)
    const [a, b, c, d, e, f] = matrizDeRecorte(m, 10)
    // Las esquinas del resultado proceden de dentro del documento.
    const det = a * d - b * c
    for (const [x, y] of [[0, 0], [m.ancho, 0], [m.ancho, m.alto], [0, m.alto]]) {
      const ox = (d * (x - e) - c * (y - f)) / det, oy = (a * (y - f) - b * (x - e)) / det
      expect(ox).toBeGreaterThanOrEqual(-1)
      expect(ox).toBeLessThanOrEqual(401)
      expect(oy).toBeGreaterThanOrEqual(-1)
      expect(oy).toBeLessThanOrEqual(201)
    }
  })

  it('ordena las esquinas marcadas en cualquier orden', () => {
    expect(ordenarEsquinas([trapecio[2], trapecio[0], trapecio[3], trapecio[1]])).toEqual(trapecio)
  })
})
