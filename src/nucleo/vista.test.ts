import { describe, expect, it } from 'vitest'
import { mantenerCentro } from './geometria.ts'
import { nombreTrasEditar } from './texto.ts'

describe('vista y texto', () => {
  it('al redimensionar la ventana, el punto central sigue en el centro', () => {
    const antes = { ancho: 800, alto: 600 }, despues = { ancho: 500, alto: 700 }
    const vista = { escala: 2, x: -100, y: 40 }
    const nueva = mantenerCentro(vista, antes, despues)
    const centro = (v: typeof vista, t: typeof antes) => [(t.ancho / 2 - v.x) / v.escala, (t.alto / 2 - v.y) / v.escala]
    expect(centro(nueva, despues)).toEqual(centro(vista, antes))
  })

  it('renombra la capa de texto solo si tenía el nombre automático', () => {
    expect(nombreTrasEditar('Hola', 'Hola', 'Adiós\nmundo')).toBe('Adiós')
    expect(nombreTrasEditar('Título', 'Hola', 'Adiós')).toBe('Título')
    expect(nombreTrasEditar('Hola copia', 'Hola', 'Adiós')).toBe('Hola copia')
  })
})
