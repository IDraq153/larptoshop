// Herramientas de vista: Zoom y Rotar vista. No cambian la imagen.
import { RotateCw, ZoomIn } from 'lucide-react'
import { ampliarZona, conAngulo } from '../nucleo/vista.ts'
import type { Editor } from '../nucleo/editor.ts'
import type { Punto, Rect } from '../nucleo/tipos.ts'
import type { EventoPuntero, Herramienta } from './tipos.ts'

const PASO = 1.5

let zona: { inicio: Punto; fin: Punto; alejar: boolean } | null = null

const rectDe = (a: Punto, b: Punto): Rect => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), ancho: Math.abs(b.x - a.x), alto: Math.abs(b.y - a.y) })

export const zoom: Herramienta = {
  id: 'zoom',
  nombre: 'Zoom',
  tecla: 'Z',
  icono: ZoomIn,
  cursor: 'zoom-in',
  ayuda: 'Clic acerca, Alt+clic aleja, arrastra un área para ampliarla. Doble clic en el botón: 100 %.',
  opciones: [],
  alBajar(_, e) {
    zona = e.boton === 0 ? { inicio: { x: e.sx, y: e.sy }, fin: { x: e.sx, y: e.sy }, alejar: e.alt } : null
  },
  alMover(editor, e) {
    if (!zona) return
    zona.fin = { x: e.sx, y: e.sy }
    editor.repintarVista()
  },
  alSubir(editor) {
    if (!zona) return
    const { inicio, fin, alejar } = zona
    zona = null
    const r = rectDe(inicio, fin)
    if (!alejar && r.ancho > 6 && r.alto > 6) editor.fijarVista(ampliarZona(editor.vista, r, editor.tamanoVista))
    else editor.zoom(editor.vista.escala * (alejar ? 1 / PASO : PASO), inicio)
  },
  alCancelar(editor) {
    zona = null
    editor.repintarVista()
  },
  dibujarGuia(g) {
    if (!zona || zona.alejar) return
    const r = rectDe(zona.inicio, zona.fin)
    g.save()
    // En coordenadas de pantalla, aunque la vista esté girada.
    const dpr = window.devicePixelRatio || 1
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.strokeStyle = '#000000'
    g.strokeRect(r.x, r.y, r.ancho, r.alto)
    g.setLineDash([4, 4])
    g.strokeStyle = '#ffffff'
    g.strokeRect(r.x, r.y, r.ancho, r.alto)
    g.restore()
  },
}

let giro: { angulo: number; inicio: number } | null = null

const centro = (editor: Editor): Punto => ({ x: editor.tamanoVista.ancho / 2, y: editor.tamanoVista.alto / 2 })
const direccion = (editor: Editor, e: EventoPuntero) => {
  const c = centro(editor)
  return (Math.atan2(e.sy - c.y, e.sx - c.x) * 180) / Math.PI
}

export function girarVista(editor: Editor, angulo: number): void {
  editor.fijarVista(conAngulo(editor.vista, angulo, centro(editor)))
}

export const rotarVista: Herramienta = {
  id: 'rotar-vista',
  nombre: 'Rotar vista',
  tecla: 'R',
  icono: RotateCw,
  cursor: 'grab',
  ayuda: 'Arrastra para girar la vista (Mayús: 15°). La imagen no cambia. Doble clic o Esc la restablecen.',
  opciones: [],
  alBajar(editor, e) {
    giro = null
    if (e.boton !== 0) return
    if ((e.clics ?? 1) >= 2) return girarVista(editor, 0)
    giro = { angulo: editor.vista.angulo ?? 0, inicio: direccion(editor, e) }
  },
  alMover(editor, e) {
    if (!giro) return
    const a = giro.angulo + direccion(editor, e) - giro.inicio
    girarVista(editor, e.mayus ? Math.round(a / 15) * 15 : Math.round(a * 10) / 10)
  },
  alSubir() { giro = null },
  alCancelar(editor) {
    if (giro) girarVista(editor, giro.angulo)
    giro = null
  },
  alTecla(editor, e) {
    if (e.key !== 'Escape' || !editor.vista.angulo) return false
    girarVista(editor, 0)
    return true
  },
  dibujarGuia(g, editor) {
    if (!giro) return
    const c = centro(editor)
    const dpr = window.devicePixelRatio || 1
    g.save()
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.translate(c.x, c.y)
    g.rotate(((editor.vista.angulo ?? 0) * Math.PI) / 180)
    // Brújula: la aguja señala el norte de la imagen.
    g.fillStyle = 'rgba(11,21,36,0.6)'
    g.strokeStyle = '#ffffff'
    g.beginPath()
    g.arc(0, 0, 26, 0, Math.PI * 2)
    g.fill()
    g.stroke()
    g.fillStyle = '#f29b9b'
    g.beginPath()
    g.moveTo(0, -22)
    g.lineTo(5, 0)
    g.lineTo(-5, 0)
    g.fill()
    g.restore()
  },
}
