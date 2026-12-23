// Las capas son inmutables, salvo mientras dura un gesto o una vista previa: entonces
// se pinta una y otra vez en el mismo lienzo. Aquí se apunta qué zona cambió para que
// las cachés de composición (estilos) solo rehagan eso.
import type { Rect } from '../nucleo/tipos.ts'

interface Registro { version: number; zonas: { version: number; zona: Rect | 'todo' }[] }
const registros = new WeakMap<HTMLCanvasElement, Registro>()
const MEMORIA = 64

export function marcarCambio(lienzo: HTMLCanvasElement, zona: Rect | 'todo' = 'todo'): void {
  const r = registros.get(lienzo) ?? { version: 0, zonas: [] }
  r.version++
  r.zonas.push({ version: r.version, zona })
  if (r.zonas.length > MEMORIA) r.zonas.shift()
  registros.set(lienzo, r)
}

export const versionDe = (lienzo: HTMLCanvasElement): number => registros.get(lienzo)?.version ?? 0

/** Zonas tocadas después de `desde`, o «todo» si ya no se recuerdan. */
export function cambiosDesde(lienzo: HTMLCanvasElement, desde: number): Rect[] | 'todo' {
  const r = registros.get(lienzo)
  if (!r || r.version === desde) return []
  const nuevas = r.zonas.filter((z) => z.version > desde)
  if (nuevas.length < r.version - desde || nuevas.some((z) => z.zona === 'todo')) return 'todo'
  return nuevas.map((z) => z.zona as Rect)
}
