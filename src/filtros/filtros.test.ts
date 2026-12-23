import { describe, expect, it } from 'vitest'
import { buscarFiltro, filtros } from './indice.ts'
import { valoresIniciales, type Parametros } from './tipos.ts'
import { desenfoqueGaussiano } from './gaussiano.ts'
import { tablaDeCurva } from './interpolacion.ts'
import { histograma, mezclarConMascara } from './proceso.ts'
import { anadirPunto, moverPunto, quitarPunto } from './puntos.ts'
import { NIVEL_NEUTRO } from './niveles.filtro.ts'
import { CURVA_NEUTRA } from './curvas.filtro.ts'

type Pixel = [number, number, number, number]
const imagen = (...pixeles: Pixel[]) => Uint8ClampedArray.from(pixeles.flat())
const muestra = imagen([10, 100, 200, 255], [250, 5, 90, 128], [0, 0, 0, 0], [128, 128, 128, 1])

function aplicar(id: string, datos: Uint8ClampedArray, p: Parametros, ancho = datos.length / 4, alto = 1) {
  return buscarFiltro(id).aplicar(datos, ancho, alto, { ...valoresIniciales(buscarFiltro(id)), ...p })
}

const niveles = (rgb: object, r: object = {}) => ({
  niveles: {
    rgb: { ...NIVEL_NEUTRO, ...rgb }, r: { ...NIVEL_NEUTRO, ...r }, g: NIVEL_NEUTRO, b: NIVEL_NEUTRO,
  },
})
const curvas = (rgb = CURVA_NEUTRA, r = CURVA_NEUTRA) => ({ curvas: { rgb, r, g: CURVA_NEUTRA, b: CURVA_NEUTRA } })

const NEUTROS: Record<string, Parametros> = {
  'brillo-contraste': { brillo: 0, contraste: 0 },
  'tono-saturacion': { tono: 0, saturacion: 0 },
  niveles: niveles({}),
  curvas: curvas(),
  desenfoque: { radio: 0 },
  enfocar: { cantidad: 0 },
  grises: { intensidad: 0 },
  sepia: { intensidad: 0 },
  invertir: { intensidad: 0 },
}

describe('registro de filtros', () => {
  it('reúne todos los archivos *.filtro.ts en orden de menú', () => {
    expect(filtros.filter((f) => f.menu === 'Ajustes').map((f) => f.id)).toEqual(['brillo-contraste', 'tono-saturacion', 'niveles', 'curvas'])
    expect(filtros.filter((f) => f.menu === 'Filtros').map((f) => f.id)).toEqual(['desenfoque', 'enfocar', 'grises', 'sepia', 'invertir'])
  })

  it.each(Object.keys(NEUTROS))('%s: con parámetros neutros no cambia nada', (id) => {
    const p = { ...valoresIniciales(buscarFiltro(id)), ...NEUTROS[id] }
    expect(buscarFiltro(id).neutro(p)).toBe(true)
    const salida = aplicar(id, muestra, NEUTROS[id])
    expect(salida).not.toBe(muestra)
    expect([...salida]).toEqual([...muestra])
  })

  it.each(['brillo-contraste', 'tono-saturacion', 'niveles', 'curvas', 'enfocar', 'grises', 'sepia', 'invertir'])(
    '%s: conserva el alfa y no modifica la entrada', (id) => {
      const antes = [...muestra]
      const salida = aplicar(id, muestra, {
        brillo: 40, contraste: 30, tono: 90, saturacion: -50,
        ...niveles({ gamma: 2 }), ...curvas([[0, 30], [255, 200]]),
      })
      expect([salida[3], salida[7], salida[11], salida[15]]).toEqual([255, 128, 0, 1])
      expect([...muestra]).toEqual(antes)
    })
})

describe('ajustes: valores conocidos', () => {
  const rgb = (d: Uint8ClampedArray) => [d[0], d[1], d[2]]
  const uno = (r: number, g: number, b: number) => imagen([r, g, b, 255])

  it('brillo suma 2,55 por unidad y recorta', () => {
    expect(rgb(aplicar('brillo-contraste', uno(0, 100, 250), { brillo: 20 }))).toEqual([51, 151, 255])
  })

  it('el contraste máximo separa a los extremos y -100 lo deja gris', () => {
    expect(rgb(aplicar('brillo-contraste', uno(100, 128, 200), { contraste: 100 }))).toEqual([0, 128, 255])
    expect(rgb(aplicar('brillo-contraste', uno(0, 100, 255), { contraste: -100 }))).toEqual([128, 128, 128])
  })

  it('tono de 120° convierte rojo en verde', () => {
    expect(rgb(aplicar('tono-saturacion', uno(255, 0, 0), { tono: 120 }))).toEqual([0, 255, 0])
    expect(rgb(aplicar('tono-saturacion', uno(255, 0, 0), { tono: -120 }))).toEqual([0, 0, 255])
  })

  it('saturación -100 deja la luminosidad HSL', () => {
    expect(rgb(aplicar('tono-saturacion', uno(200, 100, 50), { saturacion: -100 }))).toEqual([125, 125, 125])
  })

  it('niveles: entradas, gamma y salidas', () => {
    // (100 - 50) / (150 - 50) = 0,5 → 128
    expect(rgb(aplicar('niveles', uno(100, 50, 150), niveles({ negro: 50, blanco: 150 })))).toEqual([128, 0, 255])
    // 0,25 con gamma 2 → raíz = 0,5
    expect(aplicar('niveles', uno(51, 0, 0), niveles({ blanco: 204, gamma: 2 }))[0]).toBe(128)
    expect(rgb(aplicar('niveles', uno(0, 255, 255), niveles({ salidaNegro: 20, salidaBlanco: 220 })))).toEqual([20, 220, 220])
  })

  it('niveles: el canal rojo solo afecta al rojo', () => {
    expect(rgb(aplicar('niveles', uno(100, 100, 100), niveles({}, { salidaBlanco: 0 })))).toEqual([0, 100, 100])
  })

  it('curvas: invierte con dos puntos y combina canal y RGB', () => {
    expect(rgb(aplicar('curvas', uno(0, 100, 255), curvas([[0, 255], [255, 0]])))).toEqual([255, 155, 0])
    expect(rgb(aplicar('curvas', uno(0, 0, 0), curvas([[0, 255], [255, 0]], [[0, 255], [255, 255]])))).toEqual([0, 255, 255])
  })

  it('escala de grises con luminancia Rec. 709', () => {
    expect(rgb(aplicar('grises', uno(255, 0, 0), {}))).toEqual([54, 54, 54])
    expect(rgb(aplicar('grises', uno(0, 255, 0), {}))).toEqual([182, 182, 182])
  })

  it('sepia', () => {
    expect(rgb(aplicar('sepia', uno(100, 100, 100), {}))).toEqual([135, 120, 94])
  })

  it('invertir, entero y a media intensidad', () => {
    expect(rgb(aplicar('invertir', uno(0, 100, 255), {}))).toEqual([255, 155, 0])
    expect(rgb(aplicar('invertir', uno(0, 100, 255), { intensidad: 50 }))).toEqual([128, 128, 128])
  })
})

describe('interpolación de curvas', () => {
  it('pasa por los puntos y es plana fuera de ellos', () => {
    const t = tablaDeCurva([[50, 20], [128, 200], [200, 210]])
    expect([t[0], t[50], t[128], t[200], t[255]]).toEqual([20, 20, 200, 210, 210])
  })

  it('no sobreoscila: es monótona si los puntos lo son', () => {
    const t = tablaDeCurva([[0, 0], [60, 0], [70, 250], [255, 255]])
    for (let i = 1; i < 256; i++) expect(t[i]).toBeGreaterThanOrEqual(t[i - 1])
    expect(Math.max(...t.slice(0, 61))).toBe(0)
  })

  it('en un tramo con pico no se sale del rango de sus extremos', () => {
    const t = tablaDeCurva([[0, 100], [100, 200], [200, 50], [255, 60]])
    expect(Math.max(...t)).toBe(200)
    expect(Math.min(...t)).toBe(50)
  })

  it('edita puntos sin cruzarlos ni quitar los extremos', () => {
    const { puntos, indice } = anadirPunto(CURVA_NEUTRA, 128, 90)
    expect(indice).toBe(1)
    expect(moverPunto(puntos, 1, 400, -5)[1]).toEqual([254, 0])
    expect(quitarPunto(puntos, 0)).toHaveLength(3)
    expect(quitarPunto(puntos, 1)).toEqual([[0, 0], [255, 255]])
  })
})

describe('desenfoque gaussiano', () => {
  it('reparte un impulso según el núcleo calculado a mano (sigma 0,5)', () => {
    // Pesos de radio 2: 0,00026, 0,10646, 0,78657 en cada eje.
    const d = new Uint8ClampedArray(5 * 5 * 4)
    for (let i = 3; i < d.length; i += 4) d[i] = 255
    d[(2 * 5 + 2) * 4] = 255
    const s = desenfoqueGaussiano(d, 5, 5, 0.5)
    expect(s[(2 * 5 + 2) * 4]).toBe(158) // 255 · 0,78657²
    expect(s[(2 * 5 + 1) * 4]).toBe(21) // 255 · 0,78657 · 0,10646
    expect(s[(2 * 5 + 2) * 4 + 3]).toBe(255)
  })

  it.each([1, 6])('no crea halos oscuros en bordes transparentes (sigma %s)', (sigma) => {
    const lado = 41
    const d = new Uint8ClampedArray(lado * lado * 4)
    for (let y = 15; y < 26; y++) for (let x = 15; x < 26; x++) d.set([255, 0, 0, 255], (y * lado + x) * 4)
    const s = desenfoqueGaussiano(d, lado, lado, sigma)
    let parciales = 0
    for (let i = 0; i < s.length; i += 4) {
      if (s[i + 3] < 8) continue
      if (s[i + 3] < 255) parciales++
      expect([s[i], s[i + 1], s[i + 2]]).toEqual([255, 0, 0])
    }
    expect(parciales).toBeGreaterThan(0)
    // El desenfoque se extiende fuera del cuadrado original.
    expect(s[(20 * lado + 13) * 4 + 3]).toBeGreaterThan(0)
  })

  it.each([1, 8])('una imagen lisa queda igual, también en los bordes (sigma %s)', (sigma) => {
    const d = new Uint8ClampedArray(20 * 10 * 4)
    for (let i = 0; i < d.length; i += 4) d.set([40, 90, 200, 255], i)
    expect([...desenfoqueGaussiano(d, 20, 10, sigma)]).toEqual([...d])
  })

  it('con cajas conserva aproximadamente la energía y el centro', () => {
    const lado = 61
    const d = new Uint8ClampedArray(lado * lado * 4)
    for (let y = 20; y < 41; y++) for (let x = 20; x < 41; x++) d.set([255, 255, 255, 255], (y * lado + x) * 4)
    const s = desenfoqueGaussiano(d, lado, lado, 4)
    let total = 0
    for (let i = 3; i < s.length; i += 4) total += s[i]
    expect(total / (21 * 21 * 255)).toBeCloseTo(1, 1)
    expect(s[(30 * lado + 30) * 4 + 3]).toBeGreaterThan(240)
  })
})

describe('enfocar', () => {
  const fila = imagen([100, 100, 100, 255], [100, 100, 100, 255], [200, 200, 200, 255], [200, 200, 200, 255])

  it('acentúa la diferencia a cada lado del borde', () => {
    const s = aplicar('enfocar', fila, { cantidad: 100, radio: 1, umbral: 0 })
    expect(s[4]).toBeLessThan(100)
    expect(s[8]).toBeGreaterThan(200)
  })

  it('el umbral ignora las diferencias pequeñas', () => {
    expect([...aplicar('enfocar', fila, { cantidad: 100, radio: 1, umbral: 255 })]).toEqual([...fila])
  })
})

describe('mezcla con la selección e histograma', () => {
  it('interpola en color premultiplicado', () => {
    const original = imagen([0, 0, 0, 255], [0, 0, 0, 255], [0, 0, 0, 0])
    const filtrado = imagen([200, 100, 0, 255], [200, 100, 0, 255], [200, 100, 0, 255])
    const s = mezclarConMascara(original, filtrado, Uint8Array.from([0, 255, 51]))
    expect([...s.slice(0, 8)]).toEqual([0, 0, 0, 255, 200, 100, 0, 255])
    // Sobre transparente, el color no se oscurece.
    expect([...s.slice(8)]).toEqual([200, 100, 0, 51])
  })

  it('cuenta solo píxeles visibles y seleccionados', () => {
    const h = histograma(imagen([1, 2, 3, 255], [1, 2, 3, 0], [9, 9, 9, 255]), Uint8Array.from([255, 255, 0]))
    expect([h.r[1], h.g[2], h.b[3], h.r[9], h.rgb[1]]).toEqual([1, 1, 1, 0, 1])
  })
})
