// Arrastre de una guía (nueva desde una regla o ya puesta). Soltarla fuera del
// lienzo la borra.
import { Ruler } from 'lucide-react'
import { ajustarAPunto } from '../imagen/alinear.ts'
import { objetivos, TOLERANCIA_IMAN } from './imanes.ts'
import type { Editor } from '../nucleo/editor.ts'
import type { Guia, Punto } from '../nucleo/tipos.ts'
import type { Herramienta } from './tipos.ts'

/** Ancho de las reglas, en píxeles de pantalla. */
export const REGLA = 18

let estado: { indice: number; eje: Guia['eje']; posicion: number; fuera: boolean } | null = null

/** Índice de la guía bajo el punto del documento, o -1. */
export function guiaEn(editor: Editor, p: Punto): number {
  const t = 4 / editor.vista.escala
  return (editor.documento.guias ?? []).findIndex((g) => Math.abs((g.eje === 'v' ? p.x : p.y) - g.posicion) <= t)
}

/** Prepara el arrastre de una guía existente (índice) o nueva (-1). */
export function empezarGuia(editor: Editor, indice: number, eje: Guia['eje'], p: Punto): void {
  const g = editor.documento.guias?.[indice]
  estado = { indice, eje: g?.eje ?? eje, posicion: g?.posicion ?? (eje === 'v' ? p.x : p.y), fuera: indice < 0 }
}

export const arrastrarGuia: Herramienta = {
  id: 'guia',
  nombre: 'Guía',
  tecla: '',
  icono: Ruler,
  cursor: 'col-resize',
  ayuda: 'Suelta la guía sobre una regla para borrarla.',
  opciones: [],
  alBajar(editor) { editor.repintarVista() },
  alMover(editor, e) {
    if (!estado) return
    let p: Punto = { x: e.x, y: e.y }
    if (editor.ajusteMagnetico && !e.ctrl) {
      const o = objetivos(editor)
      p = ajustarAPunto(p, o, TOLERANCIA_IMAN / editor.vista.escala)
    }
    estado.posicion = Math.round(estado.eje === 'v' ? p.x : p.y)
    const { ancho, alto } = editor.tamanoVista
    estado.fuera = e.sx < REGLA || e.sy < REGLA || e.sx > ancho || e.sy > alto
    editor.repintarVista()
  },
  alSubir(editor) {
    if (!estado) return
    const { indice, eje, posicion, fuera } = estado
    estado = null
    const guias = [...(editor.documento.guias ?? [])]
    if (fuera) {
      if (indice < 0) return editor.repintarVista()
      guias.splice(indice, 1)
      return editor.confirmar('Borrar guía', { ...editor.documento, guias })
    }
    if (indice >= 0 && guias[indice].posicion === posicion) return editor.repintarVista()
    if (indice < 0) guias.push({ eje, posicion })
    else guias[indice] = { eje, posicion }
    editor.confirmar(indice < 0 ? 'Nueva guía' : 'Mover guía', { ...editor.documento, guias })
  },
  alCancelar(editor) {
    estado = null
    editor.repintarVista()
  },
}

/** Las guías tal como se ven, con la que se arrastra en su posición provisional. */
export function guiasVisibles(editor: Editor): readonly Guia[] {
  const guias = [...(editor.visible.guias ?? [])]
  if (estado) {
    const g = { eje: estado.eje, posicion: estado.posicion }
    if (estado.indice < 0) guias.push(g)
    else guias[estado.indice] = g
  }
  return guias
}
