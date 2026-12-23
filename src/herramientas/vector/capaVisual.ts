// Lo vectorial que se ve sobre el lienzo: el trazado en uso y los controles.
import { destinoActual, leerDestino } from '../../trazado/vectores.ts'
import { anclasElegidas, dibujarTrazado } from './comun.ts'
import { dibujarRadios } from './radios.ts'
import { ES_FORMA } from './formas.ts'
import type { Editor } from '../../nucleo/editor.ts'
import type { Vista } from '../../nucleo/tipos.ts'

/** Herramientas que muestran puntos de ancla. */
export const DE_ANCLAS = new Set([
  'pluma', 'pluma-libre', 'pluma-curvatura', 'anadir-ancla', 'eliminar-ancla', 'convertir-ancla', 'seleccion-trazado', 'seleccion-directa',
])

export function dibujarVectores(g: CanvasRenderingContext2D, editor: Editor, vista: Vista): void {
  if (editor.transformacion) return
  const doc = editor.visible
  const destino = destinoActual(doc)
  const trazado = leerDestino(doc, destino)
  if (!destino || !trazado) return
  const id = editor.herramientaLienzo.id
  const anclas = DE_ANCLAS.has(id)
  // El trazado de una capa solo se ve con las herramientas vectoriales; el elegido en el panel, siempre.
  if (!anclas && !ES_FORMA.has(id) && destino.tipo !== 'trazado') return
  if (destino.tipo !== 'trazado' && !doc.capas.find((c) => c.id === destino.capaId)?.visible) return
  dibujarTrazado(g, trazado, vista, { anclas, elegidas: anclasElegidas(editor, destino) })
  if (ES_FORMA.has(id) || id === 'seleccion-directa' || id === 'seleccion-trazado') dibujarRadios(g, editor, vista)
}
