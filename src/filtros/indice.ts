// Registro de filtros: cada archivo *.filtro.ts de esta carpeta se añade solo.
import type { Filtro } from './tipos.ts'

const modulos = import.meta.glob<Filtro>('./*.filtro.ts', { eager: true, import: 'default' })

export const filtros: Filtro[] = Object.values(modulos).sort((a, b) => a.orden - b.orden)

export function buscarFiltro(id: string): Filtro {
  const filtro = filtros.find((f) => f.id === id)
  if (!filtro) throw new Error(`Filtro desconocido: ${id}`)
  return filtro
}
