// Manejo de la transformación sobre el lienzo. No está en la barra: sustituye a
// la herramienta activa mientras dura.
import { Scaling } from 'lucide-react'
import {
  agarreEn, arrastrarEsquinas, arrastrarTirador, girarLibre, moverLibre, puntoMarco, puntoPivote, TIRADORES_LIBRES,
  type Agarre, type Libre, type ModoTransformar,
} from '../imagen/transformacion.ts'
import type { Editor } from '../nucleo/editor.ts'
import type { Punto } from '../nucleo/tipos.ts'
import type { Herramienta } from './tipos.ts'

/** Radio de agarre de los tiradores, en píxeles de pantalla. */
const AGARRE = 9

const GIRAR = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M15 7a6 6 0 1 0 1 4M16 3v5h-5" stroke="#000" stroke-width="4"/><path d="M15 7a6 6 0 1 0 1 4M16 3v5h-5" stroke="#fff" stroke-width="1.6"/></svg>',
)}") 10 10, crosshair`

export const NOMBRES_MODO: Record<ModoTransformar, string> = {
  libre: 'Transformación libre', escalar: 'Escalar', rotar: 'Rotar', sesgar: 'Sesgar',
  distorsionar: 'Distorsionar', perspectiva: 'Perspectiva',
}

let estado: { agarre: Agarre; inicio: Punto; valor: Libre } | null = null

const agarreDe = (editor: Editor, p: Punto): Agarre | null => {
  const t = editor.transformacion
  return t && agarreEn(t.rect, t.valor, p, AGARRE / editor.vista.escala, true)
}

export const transformar: Herramienta = {
  id: 'transformar',
  nombre: 'Transformación libre',
  tecla: '',
  icono: Scaling,
  cursor: 'default',
  ayuda: 'Mayús: proporción. Alt: desde el punto de giro. Ctrl: esquina distorsiona, lado sesga. Fuera gira. Intro aplica; Esc cancela.',
  opciones: [],
  cursorEn(editor, p) {
    const t = editor.transformacion
    const a = estado?.agarre ?? agarreDe(editor, p)
    if (!t || !a) return 'default'
    if (a.tipo === 'girar') return GIRAR
    if (a.tipo === 'mover') return 'move'
    if (a.tipo === 'pivote') return 'crosshair'
    // El cursor sigue la dirección real del tirador, también con el marco o la vista girados.
    const q = puntoMarco(t.rect, t.valor, a.hx, a.hy)
    const grados = (Math.atan2(q.y - t.valor.cy, q.x - t.valor.cx) * 180) / Math.PI + (editor.vista.angulo ?? 0)
    return ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'][((Math.round(grados / 45) % 4) + 4) % 4]
  },
  alBajar(editor, e) {
    estado = null
    const agarre = e.boton === 0 ? agarreDe(editor, e) : null
    if (agarre) estado = { agarre, inicio: { x: e.x, y: e.y }, valor: editor.transformacion!.valor }
  },
  alMover(editor, e) {
    const t = editor.transformacion
    if (!estado || !t) return
    const { agarre, inicio, valor } = estado
    const modo = t.modo ?? 'libre'
    if (agarre.tipo === 'pivote') {
      // En coordenadas del marco, para que acompañe al escalar y girar.
      const c = puntoMarco(t.rect, valor, 0, 0)
      const r = (-valor.angulo * Math.PI) / 180
      const dx = e.x - c.x, dy = e.y - c.y
      const u = (dx * Math.cos(r) - dy * Math.sin(r)) / ((t.rect.ancho * valor.ex) / 2)
      const v = (dx * Math.sin(r) + dy * Math.cos(r)) / ((t.rect.alto * valor.ey) / 2)
      const iman = (n: number) => ([-1, 0, 1].find((k) => Math.abs(n - k) < 0.08) ?? n)
      editor.fijarTransformacion({ ...valor, pivote: { x: iman(u), y: iman(v) } })
    } else if (agarre.tipo === 'mover' && modo !== 'rotar') editor.fijarTransformacion(moverLibre(valor, inicio, e, e.mayus))
    else if (agarre.tipo === 'girar' || modo === 'rotar') {
      editor.fijarTransformacion(girarLibre(valor, inicio, e, e.mayus, puntoPivote(t.rect, valor)))
    } else if (agarre.tipo === 'tirador') {
      const esquina = agarre.hx !== 0 && agarre.hy !== 0
      const deforma = modo === 'sesgar' || modo === 'distorsionar' || modo === 'perspectiva' ? modo
        : e.ctrl ? (e.mayus && e.alt && esquina ? 'perspectiva' : esquina ? 'distorsionar' : 'sesgar') : null
      editor.fijarTransformacion(deforma
        ? arrastrarEsquinas(t.rect, valor, agarre, inicio, e, deforma)
        : arrastrarTirador(t.rect, valor, agarre, inicio, e, { proporcion: e.mayus, centro: e.alt }))
    }
  },
  alSubir() { estado = null },
  alCancelar(editor) {
    if (estado) editor.fijarTransformacion(estado.valor)
    estado = null
  },
  dibujarGuia(g, editor, vista) {
    const t = editor.transformacion
    if (!t) return
    const enPantalla = (p: Punto) => ({ x: p.x * vista.escala + vista.x, y: p.y * vista.escala + vista.y })
    const marco = (hx: number, hy: number) => enPantalla(puntoMarco(t.rect, t.valor, hx, hy))
    g.save()
    g.beginPath()
    for (const [i, [hx, hy]] of ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).entries()) {
      const p = marco(hx, hy)
      if (i) g.lineTo(p.x, p.y)
      else g.moveTo(p.x, p.y)
    }
    g.closePath()
    g.lineWidth = 3
    g.strokeStyle = '#000000'
    g.stroke()
    g.lineWidth = 1
    g.strokeStyle = '#ffffff'
    g.stroke()
    g.strokeStyle = '#000000'
    g.fillStyle = '#ffffff'
    for (const h of TIRADORES_LIBRES) {
      const p = marco(h.hx, h.hy)
      g.fillRect(p.x - 4, p.y - 4, 8, 8)
      g.strokeRect(p.x - 4.5, p.y - 4.5, 9, 9)
    }
    // Punto de giro.
    const c = enPantalla(puntoPivote(t.rect, t.valor))
    g.beginPath()
    g.arc(c.x, c.y, 4, 0, Math.PI * 2)
    g.fill()
    g.stroke()
    g.beginPath()
    g.moveTo(c.x - 8, c.y)
    g.lineTo(c.x + 8, c.y)
    g.moveTo(c.x, c.y - 8)
    g.lineTo(c.x, c.y + 8)
    g.stroke()
    g.restore()
  },
}
