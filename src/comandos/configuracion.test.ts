import { describe, expect, it } from 'vitest'
import {
  asignar, avisoReservado, cargar, CLAVE_ATAJOS, conflictos, guardar, leer, motivoNoAsignable, resolver, restablecer, type Almacen,
} from './configuracion.ts'

const defs = [
  { id: 'seleccion.borrar', teclas: ['Delete', 'Backspace'] },
  { id: 'capa.borrar', teclas: ['Delete'] },
  { id: 'pincel', teclas: ['B'] },
  { id: 'borrador', teclas: ['E'] },
  { id: 'sin', teclas: [] },
  { id: 'pegar', teclas: ['Ctrl+V'], nativo: true },
]

function memoria(): Almacen & { datos: Map<string, string> } {
  const datos = new Map<string, string>()
  return { datos, getItem: (k) => datos.get(k) ?? null, setItem: (k, v) => void datos.set(k, v) }
}

describe('atajos configurables', () => {
  it('respeta los de fábrica, con Supr compartido', () => {
    const mapa = resolver(defs, {})
    expect(mapa.get('capa.borrar')).toEqual(['Delete'])
    expect(mapa.get('seleccion.borrar')).toEqual(['Delete', 'Backspace'])
    expect(conflictos(defs, {}, 'capa.borrar', 'Delete')).toEqual([])
  })

  it('detecta conflictos y al reasignar quita la tecla al anterior', () => {
    expect(conflictos(defs, {}, 'borrador', 'B')).toEqual(['pincel'])
    const pers = asignar(defs, {}, 'borrador', ['B'])
    expect(resolver(defs, pers).get('borrador')).toEqual(['B'])
    expect(resolver(defs, pers).get('pincel')).toEqual([])
    expect(pers).toEqual({ pincel: [], borrador: ['B'] })
  })

  it('quita, restablece uno (recuperando su tecla) y no guarda lo que ya es de fábrica', () => {
    const sin = asignar(defs, {}, 'pincel', [])
    expect(resolver(defs, sin).get('pincel')).toEqual([])
    expect(restablecer(defs, sin, 'pincel')).toEqual({})
    const cambiado = asignar(defs, {}, 'sin', ['B'])
    const vuelto = restablecer(defs, cambiado, 'pincel')
    expect(resolver(defs, vuelto).get('pincel')).toEqual(['B'])
    expect(resolver(defs, vuelto).get('sin')).toEqual([])
  })

  it('rechaza teclas fijas y avisa de las reservadas', () => {
    for (const t of ['Escape', 'Tab', 'Enter', 'Space', 'ArrowUp', 'Shift+ArrowUp', 'Ctrl+V', 'b', 'Control', '']) {
      expect(motivoNoAsignable(t), t).not.toBeNull()
    }
    for (const t of ['B', 'Ctrl++', 'Ctrl+ArrowUp', 'F2', 'Ctrl+Alt+Shift+K', '[']) expect(motivoNoAsignable(t), t).toBeNull()
    for (const t of ['Ctrl+N', 'Ctrl+T', 'Ctrl+W']) expect(avisoReservado(t), t).toContain('navegador')
    expect(avisoReservado('Ctrl+Alt+N')).toBeNull()
  })

  it('persiste y vuelve a leer', () => {
    const almacen = memoria()
    const pers = asignar(defs, {}, 'sin', ['Ctrl+K'])
    expect(guardar(almacen, pers)).toBe(true)
    expect(cargar(almacen, defs)).toEqual(pers)
  })

  it('valida al leer', () => {
    const texto = (atajos: unknown) => JSON.stringify({ version: 1, atajos })
    expect(leer('{roto', defs)).toEqual({})
    expect(leer('null', defs)).toEqual({})
    expect(leer(JSON.stringify({ version: 9, atajos: {} }), defs)).toEqual({})
    expect(leer(texto({ noexiste: ['B'], pincel: 'B', borrador: [3], sin: ['Escape'], pegar: ['K'] }), defs)).toEqual({})
    expect(leer(texto({ sin: ['K', 'K'] }), defs)).toEqual({ sin: ['K'] })
  })

  it('si lo guardado repite una tecla, solo la conserva uno', () => {
    const mapa = resolver(defs, { pincel: ['K'], borrador: ['K'] })
    expect([mapa.get('pincel'), mapa.get('borrador')]).toEqual([['K'], []])
  })

  it('funciona sin almacenamiento o si este falla', () => {
    const roto: Almacen = { getItem: () => { throw new Error('bloqueado') }, setItem: () => { throw new Error('lleno') } }
    expect(cargar(roto, defs)).toEqual({})
    expect(cargar(null, defs)).toEqual({})
    expect(guardar(roto, {})).toBe(false)
    expect(guardar(null, {})).toBe(false)
    expect(CLAVE_ATAJOS).toBe('larptoshop.atajos')
  })
})
