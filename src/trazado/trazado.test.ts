import { describe, expect, it } from 'vitest'
import {
  ancla, combinar, componentes, convertirEnEsquina, convertirEnSuave, dividirSegmento, evaluar, insertarAncla, leerTrazado,
  limites, masCercano, moverTirador, quitarAncla, borrarAnclas, segmento, transformar, type Trazado,
} from './modelo.ts'
import { ajustarCurvas, contornosDeMascara, trazadoDesdeMascara } from './ajuste.ts'
import { dibujoDe, FORMAS_PERSONALIZADAS, leerFigura, transformarFigura, trazadoDeFigura, type Figura } from './figuras.ts'

const p = (x: number, y: number) => ({ x, y })
const cuadrado = (x = 0, y = 0, lado = 10): Trazado => [{ cerrado: true, anclas: [ancla(p(x, y)), ancla(p(x + lado, y)), ancla(p(x + lado, y + lado)), ancla(p(x, y + lado))] }]
const curva = [p(0, 0), p(0, 10), p(10, 10), p(10, 0)] as const

describe('modelo de trazado', () => {
  it('evalúa y divide una curva sin cambiar su forma', () => {
    expect(evaluar(curva, 0)).toEqual(p(0, 0))
    expect(evaluar(curva, 0.5)).toEqual(p(5, 7.5))
    const [a, b] = dividirSegmento(curva, 0.25)
    expect(a[3]).toEqual(evaluar(curva, 0.25))
    expect(evaluar(b, 0.5)).toEqual(evaluar(curva, 0.625))
  })

  it('calcula los límites reales, no los de los tiradores', () => {
    const t: Trazado = [{ cerrado: false, anclas: [ancla(p(0, 0), undefined, p(0, 10)), ancla(p(10, 0), p(10, 10))] }]
    expect(limites(t)).toMatchObject({ x: 0, y: 0, ancho: 10, alto: 7.5 })
    expect(limites([])).toBeNull()
  })

  it('encuentra el punto más cercano y añade un ancla allí', () => {
    const c = masCercano(cuadrado(), p(5, -2))!
    expect([c.sub, c.seg, Math.round(c.t * 10) / 10, Math.round(c.distancia)]).toEqual([0, 0, 0.5, 2])
    const t = insertarAncla(cuadrado(), c.sub, c.seg, c.t)
    expect(t[0].anclas).toHaveLength(5)
    expect(t[0].anclas[1].x).toBeCloseTo(5)
    expect(limites(t)).toEqual(limites(cuadrado()))
  })

  it('quita anclas reconectando, o partiendo el trazado al borrarlas', () => {
    expect(quitarAncla(cuadrado(), 0, 1)[0]).toMatchObject({ cerrado: true })
    expect(quitarAncla(cuadrado(), 0, 1)[0].anclas).toHaveLength(3)
    const abierto = borrarAnclas(cuadrado(), new Set(['0:1']))
    expect(abierto.every((s) => !s.cerrado)).toBe(true)
    expect(borrarAnclas(cuadrado(), new Set(['0:0', '0:1', '0:2', '0:3']))).toEqual([])
  })

  it('convierte entre esquina y suave, y Alt rompe los tiradores', () => {
    const suave = convertirEnSuave(cuadrado(), 0, 1)
    const a = suave[0].anclas[1]
    expect(a.suave).toBe(true)
    expect(a.ent!.x + a.sal!.x).toBeCloseTo(2 * a.x)
    expect(convertirEnEsquina(suave, 0, 1)[0].anclas[1].sal).toBeUndefined()
    const unido = moverTirador(suave, 0, 1, 'sal', p(a.x + 3, a.y), false)[0].anclas[1]
    expect(unido.ent!.y).toBeCloseTo(a.y)
    const roto = moverTirador(suave, 0, 1, 'sal', p(a.x + 3, a.y), true)[0].anclas[1]
    expect(roto.ent).toEqual(a.ent)
    expect(roto.suave).toBeFalsy()
  })

  it('transforma anclas y tiradores, y combina por componentes', () => {
    const t = transformar(convertirEnSuave(cuadrado(), 0, 0), (q) => p(q.x * 2 + 1, q.y))
    expect(limites(t)!.x).toBeLessThanOrEqual(1)
    const juntos = combinar(cuadrado(), cuadrado(5, 5), 'restar')
    expect(juntos[1].op).toBe('restar')
    expect(componentes(juntos)).toEqual([[0], [1]])
    expect(segmento(juntos[1], 0)[0]).toEqual(p(5, 5))
  })

  it('solo admite trazados bien formados', () => {
    expect(leerTrazado(JSON.parse(JSON.stringify(cuadrado())))).toEqual(cuadrado())
    expect(leerTrazado([{ anclas: [{ x: 'a', y: 0 }], cerrado: true }])).toBeNull()
    expect(leerTrazado([{ anclas: [], cerrado: 1 }])).toBeNull()
    expect(leerTrazado([{ anclas: [{ x: 1e12, y: 0 }], cerrado: true }])).toBeNull()
    expect(leerTrazado([{ anclas: [{ x: 0, y: 0 }], cerrado: true, op: 'otra' }])).toBeNull()
  })
})

describe('ajuste de curvas', () => {
  it('ajusta un círculo dibujado con pocas anclas', () => {
    const puntos = Array.from({ length: 200 }, (_, i) => p(50 + 40 * Math.cos((i / 200) * Math.PI * 2), 50 + 40 * Math.sin((i / 200) * Math.PI * 2)))
    const s = ajustarCurvas(puntos, 1, true)!
    expect(s.cerrado).toBe(true)
    expect(s.anclas.length).toBeLessThan(12)
    for (const q of puntos) expect(masCercano([s], q)!.distancia).toBeLessThan(1.5)
  })

  it('conserva las esquinas de una línea quebrada', () => {
    const puntos = [...Array.from({ length: 30 }, (_, i) => p(i, 0)), ...Array.from({ length: 30 }, (_, i) => p(30, i))]
    const s = ajustarCurvas(puntos, 1, false)!
    expect(s.anclas.some((a) => Math.hypot(a.x - 30, a.y) < 2)).toBe(true)
    expect(ajustarCurvas([p(0, 0)], 1, false)).toBeNull()
  })

  it('saca el trazado de una selección con su agujero', () => {
    const datos = new Uint8Array(40 * 40)
    for (let y = 5; y < 35; y++) for (let x = 5; x < 35; x++) if (!(x >= 15 && x < 25 && y >= 15 && y < 25)) datos[y * 40 + x] = 255
    expect(contornosDeMascara(datos, 40, 40)).toHaveLength(2)
    const t = trazadoDesdeMascara(datos, 40, 40, 1)
    expect(t).toHaveLength(2)
    const r = limites(t)!
    for (const [obtenido, esperado] of [[r.x, 5], [r.y, 5], [r.ancho, 30], [r.alto, 30]]) expect(Math.abs(obtenido - esperado)).toBeLessThan(1.5)
    expect(trazadoDesdeMascara(new Uint8Array(100), 10, 10, 1)).toEqual([])
  })
})

describe('figuras', () => {
  const caja = { x: 10, y: 20, ancho: 100, alto: 60 }
  const figuras: Figura[] = [
    { tipo: 'rectangulo', caja, radios: [0, 0, 0, 0] },
    { tipo: 'rectangulo', caja, radios: [8, 0, 100, 4] },
    { tipo: 'elipse', caja },
    { tipo: 'triangulo', caja },
    { tipo: 'poligono', caja, lados: 6, estrella: false, interior: 50 },
    { tipo: 'poligono', caja, lados: 5, estrella: true, interior: 40 },
  ]

  it.each(figuras)('genera $tipo dentro de su caja', (f) => {
    const r = limites(trazadoDeFigura(f))!
    expect(r.x).toBeGreaterThanOrEqual(caja.x - 0.01)
    expect(r.y).toBeGreaterThanOrEqual(caja.y - 0.01)
    expect(r.x + r.ancho).toBeLessThanOrEqual(caja.x + caja.ancho + 0.01)
    expect(r.y + r.alto).toBeLessThanOrEqual(caja.y + caja.alto + 0.01)
    expect(trazadoDeFigura(f).every((s) => s.cerrado)).toBe(true)
  })

  it('cuenta los vértices del polígono y la estrella', () => {
    expect(trazadoDeFigura(figuras[4])[0].anclas).toHaveLength(6)
    expect(trazadoDeFigura(figuras[5])[0].anclas).toHaveLength(10)
  })

  it('genera la línea con grosor y puntas', () => {
    const lisa = trazadoDeFigura({ tipo: 'linea', a: p(0, 0), b: p(100, 0), grosor: 10, inicio: false, fin: false })
    expect(limites(lisa)).toMatchObject({ x: 0, ancho: 100, alto: 10 })
    const flechas = trazadoDeFigura({ tipo: 'linea', a: p(0, 0), b: p(100, 0), grosor: 10, inicio: true, fin: true })
    expect(limites(flechas)!.alto).toBeGreaterThan(20)
  })

  it('tiene al menos 20 formas propias y todas se dibujan', () => {
    expect(FORMAS_PERSONALIZADAS.length).toBeGreaterThanOrEqual(20)
    for (const f of FORMAS_PERSONALIZADAS) {
      expect(dibujoDe(f.id)).toBeTruthy()
      const r = limites(trazadoDeFigura({ tipo: 'personalizada', caja, forma: f.id }))!
      expect(r.ancho).toBeGreaterThan(20)
      expect(r.x).toBeGreaterThan(caja.x - 1)
      expect(r.x + r.ancho).toBeLessThan(caja.x + caja.ancho + 1)
    }
  })

  it('sigue siendo una figura al escalar y mover, no al girar', () => {
    expect(transformarFigura(figuras[1], [2, 0, 0, 2, 5, 5])).toMatchObject({ caja: { x: 25, y: 45, ancho: 200, alto: 120 } })
    expect(transformarFigura(figuras[1], [0, 1, -1, 0, 0, 0])).toBeNull()
    for (const f of figuras) expect(leerFigura(JSON.parse(JSON.stringify(f)))).toEqual(f)
    expect(leerFigura({ tipo: 'rectangulo', caja, radios: [1] })).toBeNull()
  })
})
