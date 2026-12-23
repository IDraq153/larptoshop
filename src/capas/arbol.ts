// El documento guarda las capas en una lista plana (de abajo arriba) en la que cada
// capa apunta a su grupo con `padre`. Orden canónico: los descendientes de un grupo
// forman un bloque contiguo justo debajo de él. Así las operaciones que recorren
// todas las capas (recortar, escalar, medir el historial) no saben nada de grupos, y
// las que cambian la estructura pasan por un árbol: con eso no puede haber ciclos.
import type { Capa } from '../nucleo/tipos.ts'

export interface Nodo { capa: Capa; hijos: Nodo[] }

/** Grupos anidados como máximo. */
export const MAX_PROFUNDIDAD = 8

export function arbol(capas: readonly Capa[]): Nodo[] {
  const nodos = new Map<string, Nodo>(capas.map((capa) => [capa.id, { capa, hijos: [] }]))
  const raiz: Nodo[] = []
  for (const capa of capas) {
    const padre = capa.padre === undefined ? undefined : nodos.get(capa.padre)
    ;(padre && padre.capa.tipo === 'grupo' ? padre.hijos : raiz).push(nodos.get(capa.id)!)
  }
  return raiz
}

/** Vuelve a la lista plana y fija el `padre` según la posición en el árbol. */
export function aLista(nodos: readonly Nodo[], padre?: string, salida: Capa[] = []): Capa[] {
  for (const n of nodos) {
    aLista(n.hijos, n.capa.id, salida)
    let capa = n.capa
    if (capa.padre !== padre) {
      const { padre: _, ...resto } = capa
      capa = padre === undefined ? resto : { ...resto, padre }
    }
    salida.push(capa)
  }
  return salida
}

/** Grupos que contienen la capa, del más cercano al de la raíz. */
export function ancestros(capas: readonly Capa[], id: string): Capa[] {
  const porId = new Map(capas.map((c) => [c.id, c]))
  const salida: Capa[] = []
  let padre = porId.get(id)?.padre
  while (padre !== undefined && salida.length <= capas.length) {
    const g = porId.get(padre)
    if (!g) break
    salida.push(g)
    padre = g.padre
  }
  return salida
}

/** La capa y todo lo que contiene, en orden de lista. */
export function subarbol(capas: readonly Capa[], id: string): Capa[] {
  return capas.filter((c) => c.id === id || ancestros(capas, c.id).some((a) => a.id === id))
}

/** De los ids dados, quita los que ya van dentro de otro de ellos. Orden de lista. */
export function raices(capas: readonly Capa[], ids: readonly string[]): string[] {
  const elegidos = new Set(ids)
  return capas.filter((c) => elegidos.has(c.id) && !ancestros(capas, c.id).some((a) => elegidos.has(a.id))).map((c) => c.id)
}

/** Niveles de grupos que aporta un nodo (una capa suelta, 0). */
export function altura(n: Nodo): number {
  return n.capa.tipo === 'grupo' ? 1 + Math.max(0, ...n.hijos.map(altura)) : 0
}

/** La lista de hermanos que contiene la capa, su posición y su grupo. */
export function ubicar(nodos: Nodo[], id: string, padre: Nodo | null = null): { lista: Nodo[]; i: number; padre: Nodo | null } | null {
  for (let i = 0; i < nodos.length; i++) {
    if (nodos[i].capa.id === id) return { lista: nodos, i, padre }
    const dentro = ubicar(nodos[i].hijos, id, nodos[i])
    if (dentro) return dentro
  }
  return null
}

export const visibleEfectiva = (capas: readonly Capa[], capa: Capa): boolean =>
  capa.visible && ancestros(capas, capa.id).every((a) => a.visible)
