// Lo que atrae al arrastrar: bordes y centros de capas y documento, y las guías.
import { ajustarAPunto, objetivosDe, type Objetivos } from '../imagen/alinear.ts'
import { limitesDeContenido } from '../imagen/sesionTransformar.ts'
import { subarbol, visibleEfectiva } from '../capas/arbol.ts'
import { limites } from '../seleccion/mascara.ts'
import type { Editor } from '../nucleo/editor.ts'
import type { Capa, Documento, Punto, Rect } from '../nucleo/tipos.ts'

/** Distancia en pantalla a la que algo se pega. */
export const TOLERANCIA_IMAN = 6

const cache = new WeakMap<HTMLCanvasElement, Rect | null>()

/** Rectángulo de lo visible de una capa de píxeles, en el documento. */
export function rectDeContenido(c: Capa): Rect | null {
  if (c.tipo) return null
  let r = cache.get(c.lienzo)
  if (r === undefined) cache.set(c.lienzo, (r = limitesDeContenido(c.lienzo)))
  return r && { ...r, x: r.x + c.x, y: r.y + c.y }
}

export function objetivos(editor: Editor, excluir: readonly string[] = []): Objetivos {
  const doc: Documento = editor.documento
  const fuera = new Set(excluir.flatMap((id) => subarbol(doc.capas, id).map((c) => c.id)))
  const rects: Rect[] = [{ x: 0, y: 0, ancho: doc.ancho, alto: doc.alto }]
  for (const c of doc.capas) {
    if (fuera.has(c.id) || !visibleEfectiva(doc.capas, c)) continue
    const r = rectDeContenido(c)
    if (r) rects.push(r)
  }
  if (doc.seleccion && !fuera.size) rects.push(limites(doc.seleccion))
  const guias = doc.guias ?? []
  return objetivosDe(rects, {
    x: guias.filter((g) => g.eje === 'v').map((g) => g.posicion),
    y: guias.filter((g) => g.eje === 'h').map((g) => g.posicion),
  })
}

/** El punto pegado a guías y bordes del documento, si «Ajustar» está activo. */
export function ajustarPunto(editor: Editor, p: Punto): Punto {
  if (!editor.ajusteMagnetico) return { x: p.x, y: p.y }
  const doc = editor.documento
  const guias = doc.guias ?? []
  return ajustarAPunto(p, objetivosDe([{ x: 0, y: 0, ancho: doc.ancho, alto: doc.alto }], {
    x: guias.filter((g) => g.eje === 'v').map((g) => g.posicion),
    y: guias.filter((g) => g.eje === 'h').map((g) => g.posicion),
  }), TOLERANCIA_IMAN / editor.vista.escala)
}
