// Recorte con perspectiva: cuatro esquinas libres que se enderezan a un rectángulo.
import { Frame } from 'lucide-react'
import { esConvexo, type Cuad } from '../imagen/homografia.ts'
import { ordenarEsquinas } from '../imagen/recorte.ts'
import type { Punto } from '../nucleo/tipos.ts'
import type { Herramienta } from './tipos.ts'

const AGARRE = 10

let estado: { indice: number; inicio: Punto; antes: readonly Punto[]; nuevo: boolean } | null = null

export const recortePerspectiva: Herramienta = {
  id: 'recorte-perspectiva',
  nombre: 'Recorte con perspectiva',
  tecla: 'C',
  icono: Frame,
  cursor: 'crosshair',
  ayuda: 'Marca las cuatro esquinas (o arrastra un marco) y ajústalas. Intro endereza; Retroceso quita una; Esc cancela.',
  opciones: [],
  alBajar(editor, e) {
    estado = null
    if (e.boton !== 0) return
    const q = editor.esquinasRecorte
    const t = AGARRE / editor.vista.escala
    const indice = q.findIndex((p) => Math.hypot(p.x - e.x, p.y - e.y) <= t)
    estado = { indice, inicio: { x: e.x, y: e.y }, antes: q, nuevo: indice < 0 && q.length === 0 }
  },
  alMover(editor, e) {
    if (!estado) return
    const p = { x: Math.round(e.x), y: Math.round(e.y) }
    if (estado.indice >= 0) {
      editor.fijarEsquinas(estado.antes.map((v, i) => (i === estado!.indice ? p : v)))
    } else if (estado.nuevo && Math.hypot(e.x - estado.inicio.x, e.y - estado.inicio.y) * editor.vista.escala > 4) {
      const a = { x: Math.round(estado.inicio.x), y: Math.round(estado.inicio.y) }
      editor.fijarEsquinas([a, { x: p.x, y: a.y }, p, { x: a.x, y: p.y }])
    }
  },
  alSubir(editor) {
    if (!estado) return
    const { indice, inicio, nuevo } = estado
    estado = null
    const q = editor.esquinasRecorte
    if (indice >= 0 || (nuevo && q.length === 4) || q.length >= 4) return
    const p = { x: Math.round(inicio.x), y: Math.round(inicio.y) }
    const puntos = [...q, p]
    editor.fijarEsquinas(puntos.length === 4 ? [...ordenarEsquinas(puntos)] : puntos)
  },
  alCancelar(editor) {
    if (estado) editor.fijarEsquinas(estado.antes)
    estado = null
  },
  alTecla(editor, e) {
    const q = editor.esquinasRecorte
    if (!q.length) return false
    if (e.key === 'Enter') editor.aplicarRecortePerspectiva()
    else if (e.key === 'Escape') editor.fijarEsquinas([])
    else if (e.key === 'Backspace' || e.key === 'Delete') editor.fijarEsquinas(q.slice(0, -1))
    else return false
    return true
  },
  alSalir(editor) { editor.esquinasRecorte = [] },
  dibujarGuia(g, editor, vista) {
    const q = editor.esquinasRecorte
    if (!q.length) return
    const px = (p: Punto) => ({ x: p.x * vista.escala + vista.x, y: p.y * vista.escala + vista.y })
    const valido = q.length === 4 && esConvexo(q as unknown as Cuad)
    g.save()
    g.beginPath()
    q.forEach((p, i) => {
      const s = px(p)
      if (i) g.lineTo(s.x, s.y)
      else g.moveTo(s.x, s.y)
    })
    if (q.length === 4) g.closePath()
    g.fillStyle = 'rgba(63,127,214,0.15)'
    if (valido) g.fill()
    g.lineWidth = 3
    g.strokeStyle = '#000000'
    g.stroke()
    g.lineWidth = 1
    g.strokeStyle = valido || q.length < 4 ? '#ffffff' : '#f29b9b'
    g.stroke()
    if (valido) {
      // Rejilla de tercios sobre el cuadrilátero.
      g.beginPath()
      const entre = (a: Punto, b: Punto, k: number) => px({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k })
      for (const k of [1 / 3, 2 / 3]) {
        for (const [a, b] of [[entre(q[0], q[1], k), entre(q[3], q[2], k)], [entre(q[0], q[3], k), entre(q[1], q[2], k)]]) {
          g.moveTo(a.x, a.y)
          g.lineTo(b.x, b.y)
        }
      }
      g.strokeStyle = 'rgba(255,255,255,0.45)'
      g.stroke()
    }
    g.fillStyle = '#ffffff'
    g.strokeStyle = '#000000'
    for (const p of q) {
      const s = px(p)
      g.fillRect(s.x - 4, s.y - 4, 8, 8)
      g.strokeRect(s.x - 4.5, s.y - 4.5, 9, 9)
    }
    g.restore()
  },
}
