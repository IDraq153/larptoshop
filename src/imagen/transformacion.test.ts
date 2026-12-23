import { describe, expect, it } from 'vitest'
import {
  agarreEn, aLocal, arrastrarTirador, envolvente, girarLibre, inicial, limitar, matrizDe, moverLibre, puntoDe,
  TIRADORES_LIBRES, LADO_TRANSFORMADO, PIXELES_TRANSFORMADOS, type Libre,
} from './transformacion.ts'

const r = { x: 100, y: 200, ancho: 80, alto: 40 }
const base = inicial(r)
const sin = { proporcion: false, centro: false }
const cerca = (p: { x: number; y: number }, x: number, y: number) => {
  expect(p.x).toBeCloseTo(x, 6)
  expect(p.y).toBeCloseTo(y, 6)
}
const arrastrar = (t: Libre, hx: -1 | 0 | 1, hy: -1 | 0 | 1, dx: number, dy: number, op = sin) => {
  const p0 = puntoDe(r, t, hx, hy)
  return arrastrarTirador(r, t, { hx, hy }, p0, { x: p0.x + dx, y: p0.y + dy }, op)
}

describe('transformación libre: geometría', () => {
  it('sin cambios es la identidad', () => {
    expect(matrizDe(r, base)).toEqual([1, 0, 0, 1, 0, 0])
    expect(envolvente(r, base)).toEqual(r)
  })

  it('cada tirador deja fijo el opuesto y sigue al puntero', () => {
    for (const { hx, hy } of TIRADORES_LIBRES) {
      const fijo = puntoDe(r, base, -hx, -hy)
      const t = arrastrar(base, hx, hy, hx * 16, hy * 8)
      cerca(puntoDe(r, t, -hx, -hy), fijo.x, fijo.y)
      expect(t.ex).toBeCloseTo(hx ? 1.2 : 1)
      expect(t.ey).toBeCloseTo(hy ? 1.2 : 1)
    }
  })

  it('con Alt escala desde el centro', () => {
    const t = arrastrar(base, 1, 0, 20, 0, { proporcion: false, centro: true })
    expect([t.cx, t.cy]).toEqual([base.cx, base.cy])
    expect(t.ex).toBeCloseTo(1.5)
  })

  it('con Mayús conserva la proporción, en esquinas y en lados', () => {
    const esquina = arrastrar(base, 1, 1, 80, 3, { proporcion: true, centro: false })
    expect(esquina.ex).toBeCloseTo(esquina.ey)
    cerca(puntoDe(r, esquina, -1, -1), 100, 200)
    const lado = arrastrar(base, 0, 1, 0, 40, { proporcion: true, centro: false })
    expect([lado.ex, lado.ey]).toEqual([2, 2])
    cerca(puntoDe(r, lado, 0, -1), 140, 200)
  })

  it('al cruzar el lado opuesto voltea sin errores y nunca queda en cero', () => {
    const t = arrastrar(base, 1, 0, -200, 0)
    expect(t.ex).toBeCloseTo(-1.5)
    cerca(puntoDe(r, t, -1, 0), 100, 220)
    const plano = arrastrar(base, 1, 0, -80, 0)
    expect(Math.abs(plano.ex * r.ancho)).toBeCloseTo(1)
    expect(envolvente(r, plano).ancho).toBeGreaterThan(0)
  })

  it('respeta los límites de tamaño', () => {
    for (const angulo of [0, 30, 45]) {
      const t = limitar(r, { ...base, ex: 1e6, ey: -1e6, angulo })
      const e = envolvente(r, t)
      expect(e.ancho).toBeLessThanOrEqual(LADO_TRANSFORMADO)
      expect(e.alto).toBeLessThanOrEqual(LADO_TRANSFORMADO)
      expect(e.ancho * e.alto).toBeLessThanOrEqual(PIXELES_TRANSFORMADOS * 1.01)
      expect(t.ey).toBeLessThan(0)
    }
    expect(limitar(r, { ...base, ex: NaN, cx: Infinity, angulo: NaN })).toMatchObject({ ex: 1, cx: 0, angulo: 0 })
  })

  it('gira según el puntero y con Mayús ajusta a 15°', () => {
    const p0 = { x: base.cx + 100, y: base.cy }
    const en = (g: number) => ({ x: base.cx + 100 * Math.cos((g * Math.PI) / 180), y: base.cy + 100 * Math.sin((g * Math.PI) / 180) })
    expect(girarLibre(base, p0, en(37), false).angulo).toBeCloseTo(37)
    expect(girarLibre(base, p0, en(37), true).angulo).toBe(30)
    expect(girarLibre(base, p0, en(-100), false).angulo).toBeCloseTo(-100)
  })

  it('escalar un marco girado sigue sus ejes', () => {
    const girado = { ...base, angulo: 90 }
    const fijo = puntoDe(r, girado, -1, 0)
    // A 90° el eje «ancho» apunta hacia abajo.
    const t = arrastrar(girado, 1, 0, 0, 40)
    expect(t.ex).toBeCloseTo(1.5)
    expect(t.ey).toBeCloseTo(1)
    cerca(puntoDe(r, t, -1, 0), fijo.x, fijo.y)
  })

  it('la inversa deshace la matriz', () => {
    const t: Libre = { cx: 30, cy: -12, ex: -1.7, ey: 0.4, angulo: 33 }
    const [a, b, c, d, e, f] = matrizDe(r, t)
    const p = { x: 113, y: 231 }
    const q = { x: a * p.x + c * p.y + e, y: b * p.x + d * p.y + f }
    cerca(aLocal(t, q), p.x - base.cx, p.y - base.cy)
  })

  it('distingue tirador, interior y exterior', () => {
    const t = { ...base, angulo: 45 }
    const esquina = puntoDe(r, t, 1, -1)
    expect(agarreEn(r, t, esquina, 5)).toEqual({ tipo: 'tirador', hx: 1, hy: -1 })
    expect(agarreEn(r, t, { x: t.cx, y: t.cy }, 5)).toEqual({ tipo: 'mover' })
    expect(agarreEn(r, t, { x: 100, y: 200 }, 5)).toEqual({ tipo: 'girar' })
  })

  it('mueve en píxeles enteros y en un solo eje con Mayús', () => {
    expect(moverLibre(base, { x: 0, y: 0 }, { x: 10.4, y: 3.6 }, false)).toMatchObject({ cx: 150, cy: 224 })
    expect(moverLibre(base, { x: 0, y: 0 }, { x: 10.4, y: 3.6 }, true)).toMatchObject({ cx: 150, cy: 220 })
  })

  it('los giros de 90° y volteos caen en píxeles enteros', () => {
    const impar = { x: 0, y: 0, ancho: 5, alto: 2 }
    for (const n of matrizDe(impar, { ...inicial(impar), angulo: 90 })) expect(Number.isInteger(n)).toBe(true)
    expect(matrizDe(r, { ...base, ex: -1 })).toEqual([-1, 0, 0, 1, 280, 0])
  })
})
