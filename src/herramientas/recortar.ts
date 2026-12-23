import { Crop } from 'lucide-react'
import { ajustarMarco, limitarAlDocumento, puntoDeTirador, TIRADORES, tiradorEn, type Tirador } from '../imagen/marco.ts'
import { ajustarProporcion, anguloDeEnderezado, marcoConProporcion, marcoEnderezado } from '../imagen/recorte.ts'
import { girar } from '../nucleo/vista.ts'
import { rectDeArrastre } from './arrastre.ts'
import type { Editor } from '../nucleo/editor.ts'
import type { Punto, Rect } from '../nucleo/tipos.ts'
import type { Herramienta } from './tipos.ts'

/** Radio de agarre de los tiradores, en píxeles de pantalla. */
const AGARRE = 9

export const PROPORCIONES: Record<string, number | null> = {
  libre: null, original: null, '1:1': 1, '4:5': 4 / 5, '16:9': 16 / 9, '3:2': 3 / 2, personalizada: null,
}

/** Proporción exigida (ancho / alto), o null si el marco es libre. */
export function razonDeRecorte(editor: Editor): number | null {
  const o = editor.opciones.recortar
  const p = o.proporcion as string
  if (p === 'original') return editor.documento.ancho / editor.documento.alto
  if (p === 'personalizada') return (o.razonAncho as number) / (o.razonAlto as number)
  return PROPORCIONES[p] ?? null
}

interface Estado {
  tirador: Tirador | null
  inicio: Punto
  marco: Rect | null
  angulo: number
  accion: 'marco' | 'girar' | 'enderezar'
  fin: Punto
}

let estado: Estado | null = null

const CURSORES: Record<Tirador, number> = { n: 90, s: 90, e: 0, o: 0, no: 45, se: 45, ne: 135, so: 135, mover: -1 }

const centroDe = (r: Rect): Punto => ({ x: r.x + r.ancho / 2, y: r.y + r.alto / 2 })

/** El punto en los ejes del marco (deshaciendo su giro). */
export function aMarco(p: Punto, marco: Rect, angulo: number): Punto {
  const c = centroDe(marco)
  const q = girar({ x: p.x - c.x, y: p.y - c.y }, -angulo)
  return { x: q.x + c.x, y: q.y + c.y }
}

const completo = (editor: Editor, m: Rect) =>
  !editor.anguloRecorte && m.ancho === editor.documento.ancho && m.alto === editor.documento.alto

export const recortar: Herramienta = {
  id: 'recortar',
  nombre: 'Recortar',
  tecla: 'C',
  icono: Crop,
  cursor: 'crosshair',
  ayuda: 'Ajusta el marco; fuera de él, arrastra para girar. Ctrl+arrastrar traza una línea para enderezar. Intro aplica; Esc cancela.',
  opciones: [
    { tipo: 'lista', clave: 'proporcion', etiqueta: 'Proporción', porDefecto: 'libre', valores: [
      { valor: 'libre', nombre: 'Libre' }, { valor: 'original', nombre: 'Original' }, { valor: '1:1', nombre: '1:1' },
      { valor: '4:5', nombre: '4:5' }, { valor: '16:9', nombre: '16:9' }, { valor: '3:2', nombre: '3:2' },
      { valor: 'personalizada', nombre: 'Personalizada' },
    ] },
    { tipo: 'numero', clave: 'razonAncho', etiqueta: 'Ancho', min: 1, max: 100, porDefecto: 2, visible: (o) => o.proporcion === 'personalizada' },
    { tipo: 'numero', clave: 'razonAlto', etiqueta: 'Alto', min: 1, max: 100, porDefecto: 1, visible: (o) => o.proporcion === 'personalizada' },
    { tipo: 'casilla', clave: 'eliminar', etiqueta: 'Eliminar píxeles recortados', porDefecto: true },
  ],
  cursorEn(editor, p) {
    const marco = editor.marcoRecorte
    if (!marco || editor.enderezando) return 'crosshair'
    const q = aMarco(p, marco, editor.anguloRecorte)
    const t = tiradorEn(marco, q, AGARRE / editor.vista.escala)
    if (!t) return 'grab'
    // Con el marco a tamaño completo, arrastrar dentro dibuja uno nuevo.
    if (t === 'mover') return completo(editor, marco) ? 'crosshair' : 'move'
    const g = CURSORES[t] + editor.anguloRecorte + (editor.vista.angulo ?? 0)
    return ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'][((Math.round(g / 45) % 4) + 4) % 4]
  },
  alBajar(editor, e) {
    estado = null
    if (e.boton !== 0) return
    const marco = editor.marcoRecorte
    const angulo = editor.anguloRecorte
    const q = marco ? aMarco(e, marco, angulo) : e
    let tirador = marco ? tiradorEn(marco, q, AGARRE / editor.vista.escala) : null
    let accion: Estado['accion'] = 'marco'
    if (editor.enderezando || e.ctrl) accion = 'enderezar'
    else if (marco && !tirador) accion = 'girar'
    if (tirador === 'mover' && completo(editor, marco!)) tirador = null
    estado = { tirador, inicio: { x: e.x, y: e.y }, fin: { x: e.x, y: e.y }, marco, angulo, accion }
  },
  alMover(editor, e) {
    if (!estado) return
    const { ancho, alto } = editor.documento
    const { tirador, inicio, marco, angulo, accion } = estado
    estado.fin = { x: e.x, y: e.y }
    const razon = razonDeRecorte(editor)
    if (accion === 'enderezar') return editor.repintarVista()
    if (accion === 'girar' && marco) {
      const c = centroDe(marco)
      const de = (p: Punto) => (Math.atan2(p.y - c.y, p.x - c.x) * 180) / Math.PI
      let a = angulo + de(e) - de(inicio)
      a = e.mayus ? Math.round(a / 15) * 15 : Math.round(a * 10) / 10
      editor.anguloRecorte = ((((a + 180) % 360) + 360) % 360) - 180
      return editor.fijarMarco(marco)
    }
    if (tirador && marco) {
      const c = centroDe(marco)
      // Con el marco girado se trabaja en sus ejes y puede salirse del lienzo.
      const d = girar({ x: e.x - inicio.x, y: e.y - inicio.y }, -angulo)
      const libre = angulo !== 0
      let r = ajustarMarco(libre ? { ...marco, x: marco.x + 1e5, y: marco.y + 1e5 } : marco, tirador, d.x, d.y, libre ? 2e5 : ancho, libre ? 2e5 : alto)
      if (libre) r = { ...r, x: r.x - 1e5, y: r.y - 1e5 }
      if (razon && tirador !== 'mover') {
        r = ajustarProporcion(r, tirador, razon)
        if (!libre) {
          const dentro = r.x >= 0 && r.y >= 0 && r.x + r.ancho <= ancho && r.y + r.alto <= alto
          if (!dentro) return
        }
      }
      if (libre && tirador !== 'mover') {
        // El lado opuesto queda quieto también tras girar.
        const n = centroDe(r)
        const g = girar({ x: n.x - c.x, y: n.y - c.y }, angulo)
        r = { ...r, x: Math.round(c.x + g.x - r.ancho / 2), y: Math.round(c.y + g.y - r.alto / 2) }
      } else if (libre) r = { ...marco, x: Math.round(marco.x + e.x - inicio.x), y: Math.round(marco.y + e.y - inicio.y) }
      editor.fijarMarco(r)
    } else {
      let r = rectDeArrastre(inicio, e, e.mayus)
      if (razon) r = ajustarProporcion(r, `${e.y < inicio.y ? 'n' : 's'}${e.x < inicio.x ? 'o' : 'e'}` as Tirador, razon)
      const nuevo = limitarAlDocumento(r, ancho, alto)
      if (nuevo) {
        editor.anguloRecorte = 0
        editor.fijarMarco(nuevo)
      }
    }
  },
  alSubir(editor) {
    if (!estado) return
    const { accion, inicio, fin } = estado
    estado = null
    if (accion === 'enderezar' && Math.hypot(fin.x - inicio.x, fin.y - inicio.y) * editor.vista.escala > 5) {
      const { ancho, alto } = editor.documento
      editor.anguloRecorte = Math.round(anguloDeEnderezado(inicio, fin) * 100) / 100
      editor.enderezando = false
      let m = marcoEnderezado(ancho, alto, editor.anguloRecorte)
      const razon = razonDeRecorte(editor)
      if (razon) {
        const r = marcoConProporcion(m.ancho, m.alto, razon)
        m = { ...r, x: m.x + r.x, y: m.y + r.y }
      }
      editor.fijarMarco(m)
    }
    editor.repintarVista()
  },
  alCancelar(editor) {
    if (estado) {
      editor.anguloRecorte = estado.angulo
      editor.fijarMarco(estado.marco)
    }
    estado = null
  },
  dibujarGuia(g, editor, vista) {
    const m = editor.marcoRecorte
    if (!m) return
    const doc = editor.documento
    const e = vista.escala
    const x = m.x * e + vista.x, y = m.y * e + vista.y, w = m.ancho * e, h = m.alto * e
    const cx = x + w / 2, cy = y + h / 2
    const a = (editor.anguloRecorte * Math.PI) / 180
    g.save()
    g.fillStyle = 'rgba(0,0,0,0.6)'
    g.beginPath()
    g.rect(vista.x, vista.y, doc.ancho * e, doc.alto * e)
    g.save()
    g.translate(cx, cy)
    g.rotate(a)
    g.rect(-w / 2, -h / 2, w, h)
    g.restore()
    g.fill('evenodd')
    g.save()
    g.translate(cx, cy)
    g.rotate(a)
    g.translate(-cx, -cy)
    // Guía de tercios.
    g.strokeStyle = 'rgba(255,255,255,0.45)'
    g.lineWidth = 1
    g.beginPath()
    for (const k of [1 / 3, 2 / 3]) {
      g.moveTo(x + w * k, y)
      g.lineTo(x + w * k, y + h)
      g.moveTo(x, y + h * k)
      g.lineTo(x + w, y + h * k)
    }
    g.stroke()
    g.strokeStyle = '#ffffff'
    g.strokeRect(x, y, w, h)
    g.strokeStyle = '#000000'
    g.fillStyle = '#ffffff'
    for (const t of TIRADORES) {
      const p = puntoDeTirador(m, t)
      const px = p.x * e + vista.x, py = p.y * e + vista.y
      g.fillRect(px - 4, py - 4, 8, 8)
      g.strokeRect(px - 4.5, py - 4.5, 9, 9)
    }
    g.restore()
    if (estado?.accion === 'enderezar') {
      for (const [color, ancho] of [['#000000', 3], ['#ffffff', 1]] as const) {
        g.strokeStyle = color
        g.lineWidth = ancho
        g.beginPath()
        g.moveTo(estado.inicio.x * e + vista.x, estado.inicio.y * e + vista.y)
        g.lineTo(estado.fin.x * e + vista.x, estado.fin.y * e + vista.y)
        g.stroke()
      }
    }
    g.restore()
  },
}
