import { describe, expect, it } from 'vitest'
import { envolver, GENERADOS, leerMotivosGuardados } from '../nucleo/motivos.ts'
import { esponjar } from '../retoque/esponja.ts'
import { borrarCobertura } from '../retoque/borradorMagico.ts'
import { acumularConTope, azar, crearPunta, PREAJUSTES, suavizarPunto } from './puntas.ts'
import { borrarFondo, marcarZona, mezclarColor, sustituir } from '../retoque/sustitucion.ts'
import { arrastrarDedo, cargarDedo, sellarMezcla, type Lamina } from '../retoque/arrastre.ts'

const alfa = (p: { ancho: number; alfa: Uint8Array }, x: number, y: number) => p.alfa[y * p.ancho + x]

describe('puntas', () => {
  it('la redonda dura cubre el centro y no las esquinas; la suave decae', () => {
    const dura = crearPunta(20, { forma: 'redonda', dureza: 100, angulo: 0, redondez: 100 })
    expect([alfa(dura, 11, 11), alfa(dura, 0, 0), alfa(dura, 4, 11)]).toEqual([255, 0, 255])
    const suave = crearPunta(20, { forma: 'redonda', dureza: 0, angulo: 0, redondez: 100 })
    expect(alfa(suave, 4, 11)).toBeGreaterThan(0)
    expect(alfa(suave, 4, 11)).toBeLessThan(alfa(suave, 8, 11))
  })

  it('el lápiz no tiene valores intermedios, y con 1 px pinta un solo píxel', () => {
    const p = crearPunta(9, { forma: 'redonda', dureza: 20, angulo: 0, redondez: 100 }, true)
    expect(new Set(p.alfa)).toEqual(new Set([0, 255]))
    expect(Array.from(crearPunta(1, { forma: 'redonda', dureza: 100, angulo: 0, redondez: 100 }, true).alfa)).toEqual([255])
  })

  it('redondez y ángulo aplastan y giran la punta', () => {
    const plana = crearPunta(20, { forma: 'redonda', dureza: 100, angulo: 0, redondez: 30 })
    expect([alfa(plana, 3, 11), alfa(plana, 11, 3)]).toEqual([255, 0])
    const girada = crearPunta(20, { forma: 'redonda', dureza: 100, angulo: 90, redondez: 30 })
    expect([alfa(girada, 3, 11), alfa(girada, 11, 3)]).toEqual([0, 255])
  })

  it('cada preajuste dibuja algo y siempre lo mismo', () => {
    expect(PREAJUSTES.length).toBeGreaterThanOrEqual(10)
    for (const p of PREAJUSTES) {
      const a = crearPunta(40, p)
      expect(a.alfa.some((v) => v > 0), p.id).toBe(true)
      expect(crearPunta(40, p).alfa).toEqual(a.alfa)
    }
    expect([azar(3)(), azar(3)()]).toEqual([azar(3)(), azar(3)()])
  })

  it('la opacidad por presión no pasa del techo aunque se repita el sello', () => {
    const punta = crearPunta(4, { forma: 'redonda', dureza: 100, angulo: 0, redondez: 100 })
    const c = new Uint8Array(punta.ancho * punta.alto)
    for (let i = 0; i < 20; i++) acumularConTope(c, punta.ancho, punta.alto, punta, 0, 0, 1, 0.5)
    expect(Math.max(...c)).toBeGreaterThan(120)
    expect(Math.max(...c)).toBeLessThanOrEqual(128)
  })

  it('el suavizado rezaga el punto', () => {
    expect(suavizarPunto({ x: 0, y: 0 }, { x: 10, y: 0 }, 0).x).toBe(10)
    expect(suavizarPunto({ x: 0, y: 0 }, { x: 10, y: 0 }, 100).x).toBeCloseTo(0.8)
  })
})

/** Imagen de 6×6: mitad izquierda roja (con textura) y mitad derecha azul. */
function dosColores(): Uint8ClampedArray {
  const d = new Uint8ClampedArray(6 * 6 * 4)
  for (let i = 0; i < 36; i++) d.set(i % 6 < 3 ? [200 + (i % 2) * 20, 30, 30, 255] : [30, 30, 200, 255], i * 4)
  return d
}
const sello = { ancho: 6, alto: 6, alfa: new Uint8Array(36).fill(255) }

describe('sustitución de color y borrador de fondos', () => {
  it('solo cambia lo parecido a la muestra y conserva la textura', () => {
    const original = dosColores(), salida = dosColores(), fuerza = new Uint8Array(36)
    marcarZona(original, 6, 6, fuerza, sello, 0, 0, { muestra: [200, 30, 30], tolerancia: 30, limites: 'no-contiguo' })
    sustituir(original, salida, 6, fuerza, [0, 200, 0], 'color', 1, null, 0, 0, 6, 6)
    expect(salida[1]).toBeGreaterThan(salida[0])
    // La diferencia de luminosidad entre píxeles vecinos se mantiene.
    expect(salida[4 + 1]).toBeGreaterThan(salida[1])
    expect(Array.from(salida.slice(5 * 4, 5 * 4 + 4))).toEqual([30, 30, 200, 255])
  })

  it('contiguo no salta al otro lado de una franja', () => {
    const d = dosColores()
    for (let y = 0; y < 6; y++) d.set([200, 30, 30, 255], (y * 6 + 5) * 4)
    const fuerza = new Uint8Array(36)
    const o = { muestra: [200, 30, 30] as const, tolerancia: 30 }
    // El centro del sello (3, 3) se desplaza para caer en la mitad roja.
    marcarZona(d, 6, 6, fuerza, sello, -2, 0, { ...o, limites: 'contiguo' })
    expect([fuerza[0], fuerza[5]]).toEqual([255, 0])
  })

  it('cada modo toma su componente', () => {
    const gris = mezclarColor([100, 100, 100], [255, 0, 0], 'saturacion')
    expect(gris.map(Math.round)).toEqual([100, 100, 100])
    const claro = mezclarColor([100, 0, 0], [255, 255, 255], 'luminosidad')
    expect(claro.map(Math.round)).toEqual([255, 255, 255])
    const tono = mezclarColor([200, 50, 50], [0, 0, 255], 'tono')
    expect(tono[2]).toBeGreaterThan(tono[0])
  })

  it('el borrador de fondos quita alfa y respeta el color protegido y la selección', () => {
    const original = dosColores(), salida = dosColores(), fuerza = new Uint8Array(36)
    marcarZona(original, 6, 6, fuerza, sello, 0, 0, { muestra: [30, 30, 200], tolerancia: 100, limites: 'no-contiguo', protegido: [200, 30, 30] })
    const seleccion = new Uint8Array(36).fill(255)
    seleccion[5] = 0
    borrarFondo(original, salida, 6, fuerza, seleccion, 0, 0, 6, 6)
    expect([salida[3], salida[3 * 4 + 3], salida[5 * 4 + 3]]).toEqual([255, 0, 255])
  })
})

const lamina = (datos: Uint8ClampedArray, seleccion: Uint8Array | null = null): Lamina => ({ datos, ancho: 6, alto: 6, seleccion })
const punto = { ancho: 2, alto: 2, alfa: new Uint8Array(4).fill(255) }

describe('dedo y pincel mezclador', () => {
  it('el dedo arrastra el color hacia donde se mueve', () => {
    const l = lamina(dosColores())
    const carga = cargarDedo(l, punto, 0, 0, null)
    for (let x = 0; x <= 4; x++) arrastrarDedo(l, punto, x, 0, carga, 0.9)
    expect(l.datos[4 * 4]).toBeGreaterThan(100)
    expect(l.datos[5 * 6 * 4]).toBe(200 + 0)
  })

  it('pintar con los dedos empieza con el color dado, y la selección lo limita', () => {
    const l = lamina(dosColores(), new Uint8Array(36))
    arrastrarDedo(l, punto, 0, 0, cargarDedo(l, punto, 0, 0, [0, 255, 0, 1]), 1)
    expect(l.datos).toEqual(dosColores())
    const libre = lamina(dosColores())
    arrastrarDedo(libre, punto, 0, 0, cargarDedo(libre, punto, 0, 0, [0, 255, 0, 1]), 1)
    expect(Array.from(libre.datos.slice(0, 4))).toEqual([0, 255, 0, 255])
  })

  it('el mezclador deposita pintura, recoge color si está húmedo y se gasta', () => {
    const l = lamina(dosColores())
    const m = { deposito: [0, 255, 0] as [number, number, number], restante: 1 }
    sellarMezcla(l, punto, 4, 4, m, { humedad: 1, carga: 0.2, mezcla: 1, flujo: 1 }, 1)
    expect(m.deposito[2]).toBeGreaterThan(100)
    expect(m.restante).toBeLessThan(1)
    const seco = lamina(dosColores())
    sellarMezcla(seco, punto, 0, 0, { deposito: [0, 255, 0], restante: 1 }, { humedad: 0, carga: 1, mezcla: 0, flujo: 1 }, 1)
    expect(seco.datos[1]).toBeGreaterThan(100)
  })
})

describe('borrador mágico', () => {
  it('resta alfa según cobertura, opacidad y selección', () => {
    const d = dosColores()
    const cobertura = new Uint8Array(36)
    cobertura.fill(255, 0, 3)
    const seleccion = new Uint8Array(36).fill(255)
    seleccion[2] = 0
    expect(borrarCobertura(d, cobertura, 0.5, seleccion)).toBe(true)
    expect([d[3], d[4 * 2 + 3], d[4 * 3 + 3]]).toEqual([128, 255, 255])
    expect(borrarCobertura(d, new Uint8Array(36), 1)).toBe(false)
  })
})

describe('motivos', () => {
  it('envuelve las coordenadas y los generados son opacos y distintos', () => {
    expect([envolver(-1, 8), envolver(9, 8), envolver(0, 8)]).toEqual([7, 1, 0])
    const firmas = GENERADOS.map((g) => Array.from({ length: g.lado * 2 }, (_, i) => g.pixel(i % g.lado, (i * 3) % g.lado).join()).join(';'))
    expect(new Set(firmas).size).toBe(GENERADOS.length)
  })

  it('lo guardado se valida', () => {
    const bueno = { id: 'propio-1', nombre: 'Uno', imagen: 'data:image/png;base64,AAAA' }
    expect(leerMotivosGuardados(JSON.stringify([bueno, { ...bueno, imagen: 'https://ejemplo' }, { ...bueno, id: 'x' }, null]))).toEqual([bueno])
    for (const malo of [null, '{', '{}', '"a"']) expect(leerMotivosGuardados(malo)).toEqual([])
  })
})

describe('esponja', () => {
  const rosa = () => new Uint8ClampedArray([200, 100, 100, 255, 90, 90, 90, 128])

  it('satura y desatura sin tocar el alfa ni los grises', () => {
    const mas = esponjar(rosa(), 'saturar', 50, false), menos = esponjar(rosa(), 'desaturar', 100, false)
    expect(mas[0] - mas[1]).toBeGreaterThan(100)
    expect(menos[0]).toBe(menos[1])
    expect(Array.from(mas.slice(4))).toEqual([90, 90, 90, 128])
    expect(menos[3]).toBe(255)
  })

  it('con intensidad natural cambia menos', () => {
    expect(esponjar(rosa(), 'saturar', 50, true)[0]).toBeLessThan(esponjar(rosa(), 'saturar', 50, false)[0])
  })
})
