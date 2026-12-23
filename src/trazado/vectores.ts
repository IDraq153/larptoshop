// Operaciones sobre los datos vectoriales de una capa y del documento.
import { dibujarForma, rasterDeMascara } from './rasterizar.ts'
import { transformarFigura, trazadoDeFigura } from './figuras.ts'
import { desplazar, transformar, type FnPunto, type Trazado } from './modelo.ts'
import type { DatosForma, MascaraVectorial, TrazadoGuardado } from './tipos.ts'
import type { Matriz } from '../imagen/geometria.ts'
import type { Capa, Documento } from '../nucleo/tipos.ts'

/** Cambios para que la capa muestre esos datos de forma. */
export const conForma = (forma: DatosForma): Pick<Capa, 'forma' | 'lienzo' | 'x' | 'y'> => ({ forma, ...dibujarForma(forma) })

export const mascaraVectorial = (trazado: Trazado, activa = true): MascaraVectorial => ({ trazado, activa, raster: rasterDeMascara(trazado) })

/** Mover no vuelve a dibujar nada: trazados y píxeles se desplazan juntos. */
export function desplazarForma(f: DatosForma, dx: number, dy: number): DatosForma {
  const figura = f.figura && transformarFigura(f.figura, [1, 0, 0, 1, dx, dy])
  return { ...f, trazado: desplazar(f.trazado, dx, dy), ...(figura && { figura }) }
}

export function desplazarMascaraVectorial(m: MascaraVectorial, dx: number, dy: number): MascaraVectorial {
  return { ...m, trazado: desplazar(m.trazado, dx, dy), raster: { ...m.raster, x: m.raster.x + dx, y: m.raster.y + dy } }
}

export const porMatriz = ([a, b, c, d, e, f]: Matriz): FnPunto => (p) => ({ x: a * p.x + c * p.y + e, y: b * p.x + d * p.y + f })

/** La forma transformada como vector; la figura se conserva si sigue describiéndola. */
export function transformarForma(forma: DatosForma, f: FnPunto, matriz?: Matriz): DatosForma {
  const figura = matriz && forma.figura ? transformarFigura(forma.figura, matriz) : null
  const { figura: _, ...resto } = forma
  return figura ? { ...resto, figura, trazado: trazadoDeFigura(figura) } : { ...resto, trazado: transformar(forma.trazado, f) }
}

export const transformarGuardados = (lista: readonly TrazadoGuardado[] | undefined, f: FnPunto) =>
  lista?.map((t) => ({ ...t, trazado: transformar(t.trazado, f) }))

// ---- A qué trazado afectan la pluma y la selección de trazados ----
export type Destino = { tipo: 'trazado'; id: string } | { tipo: 'forma' | 'mascara'; capaId: string }

export const claveDestino = (d: Destino) => (d.tipo === 'trazado' ? d.id : `${d.tipo}:${d.capaId}`)

/** El trazado elegido en el panel o, si no hay, el de la capa activa. */
export function destinoActual(doc: Documento): Destino | null {
  const id = doc.trazadoActivo
  if (id && doc.trazados?.some((t) => t.id === id)) return { tipo: 'trazado', id }
  const c = doc.capas.find((x) => x.id === doc.activaId)
  if (c?.forma) return { tipo: 'forma', capaId: c.id }
  return c?.mascaraVectorial ? { tipo: 'mascara', capaId: c.id } : null
}

export function leerDestino(doc: Documento, d: Destino | null): Trazado | null {
  if (!d) return null
  if (d.tipo === 'trazado') return doc.trazados?.find((t) => t.id === d.id)?.trazado ?? null
  const c = doc.capas.find((x) => x.id === d.capaId)
  return (d.tipo === 'forma' ? c?.forma?.trazado : c?.mascaraVectorial?.trazado) ?? null
}

/** El documento con ese trazado cambiado. Editar anclas deja de ser una figura «viva». */
export function conDestinoVectorial(doc: Documento, d: Destino, trazado: Trazado): Documento {
  if (d.tipo === 'trazado') return { ...doc, trazados: doc.trazados?.map((t) => (t.id === d.id ? { ...t, trazado } : t)) }
  return {
    ...doc,
    capas: doc.capas.map((c) => {
      if (c.id !== d.capaId) return c
      if (d.tipo === 'mascara') return { ...c, mascaraVectorial: mascaraVectorial(trazado, c.mascaraVectorial!.activa) }
      const { figura: _, ...forma } = c.forma!
      return { ...c, ...conForma({ ...forma, trazado }) }
    }),
  }
}
