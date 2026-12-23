import { describe, expect, it } from 'vitest'
import { cuantasCaben } from './BarraAjustable.tsx'

describe('barra de opciones ajustable', () => {
  it('muestra todo si cabe, sin reservar el botón', () => {
    expect(cuantasCaben([100, 100], 210)).toBe(2)
  })
  it('deja sitio para «Más opciones» si no cabe', () => {
    expect(cuantasCaben([100, 100, 100], 250)).toBe(2)
    expect(cuantasCaben([100, 100, 100], 230)).toBe(1)
    expect(cuantasCaben([100], 50)).toBe(0)
  })
  it('las piezas vacías no ocupan', () => {
    expect(cuantasCaben([0, 100, 0], 100)).toBe(3)
  })
})
