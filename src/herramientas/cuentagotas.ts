// Cuentagotas, muestra de color y regla.
import { Pipette, Ruler, Target } from 'lucide-react'
import { componer } from '../capas/composicion.ts'
import { contexto, crearLienzo } from '../nucleo/lienzo.ts'
import { rgbAHex } from '../nucleo/color.ts'
import { limitarAngulo } from '../seleccion/poligono.ts'
import type { Editor } from '../nucleo/editor.ts'
import type { Documento, Punto } from '../nucleo/tipos.ts'
import type { DefOpcion, EventoPuntero, Herramienta } from './tipos.ts'

export const MAX_MUESTRAS = 4

const opcionMuestra: DefOpcion = {
  tipo: 'lista', clave: 'muestra', etiqueta: 'Tamaño de muestra', porDefecto: '1', valores: [
    { valor: '1', nombre: 'Punto' }, { valor: '3', nombre: '3 × 3' }, { valor: '5', nombre: '5 × 5' },
    { valor: '11', nombre: '11 × 11' }, { valor: '31', nombre: '31 × 31' },
  ],
}

/** Color medio (r, g, b, a) del cuadrado de lado `lado` centrado en el punto; null fuera. */
export function colorEn(doc: Documento, p: Punto, lado: number): [number, number, number, number] | null {
  const x = Math.floor(p.x), y = Math.floor(p.y)
  if (x < 0 || y < 0 || x >= doc.ancho || y >= doc.alto) return null
  const m = Math.floor(lado / 2)
  const r = { x: Math.max(0, x - m), y: Math.max(0, y - m), ancho: 0, alto: 0 }
  r.ancho = Math.min(doc.ancho, x + m + 1) - r.x
  r.alto = Math.min(doc.alto, y + m + 1) - r.y
  const lienzo = crearLienzo(r.ancho, r.alto)
  const g = contexto(lienzo, true)
  g.translate(-r.x, -r.y)
  componer(g, doc, r)
  const d = g.getImageData(0, 0, r.ancho, r.alto).data
  let rojo = 0, verde = 0, azul = 0, alfa = 0
  for (let i = 0; i < d.length; i += 4) {
    rojo += d[i] * d[i + 3]
    verde += d[i + 1] * d[i + 3]
    azul += d[i + 2] * d[i + 3]
    alfa += d[i + 3]
  }
  if (!alfa) return [0, 0, 0, 0]
  return [Math.round(rojo / alfa), Math.round(verde / alfa), Math.round(azul / alfa), Math.round(alfa / (d.length / 4))]
}

let secundario = false

function tomar(editor: Editor, e: EventoPuntero) {
  const c = colorEn(editor.documento, e, Number(editor.opcion<string>('muestra', 'cuentagotas')))
  if (!c || !c[3]) return
  editor.fijarColor(secundario ? 'secundario' : 'primario', rgbAHex(c[0], c[1], c[2]))
}

export const cuentagotas: Herramienta = {
  id: 'cuentagotas',
  nombre: 'Cuentagotas',
  tecla: 'I',
  icono: Pipette,
  cursor: 'copy',
  ayuda: 'Clic toma el color primario; Alt+clic o clic derecho, el secundario.',
  opciones: [opcionMuestra],
  alBajar(editor, e) {
    secundario = e.boton === 2 || e.alt
    tomar(editor, e)
  },
  alMover: tomar,
  alSubir() {},
  alCancelar() {},
}

let arrastrada = -1

export const muestraColor: Herramienta = {
  id: 'muestra-color',
  nombre: 'Muestra de color',
  tecla: 'I',
  icono: Target,
  cursor: 'crosshair',
  ayuda: 'Clic coloca un punto de muestra (hasta 4); arrástralo para moverlo y Alt+clic lo quita.',
  opciones: [],
  alBajar(editor, e) {
    arrastrada = -1
    if (e.boton !== 0) return
    const t = 8 / editor.vista.escala
    const i = editor.muestras.findIndex((p) => Math.hypot(p.x - e.x, p.y - e.y) <= t)
    if (e.alt) {
      if (i >= 0) editor.fijarMuestras(editor.muestras.filter((_, k) => k !== i))
      return
    }
    const p = { x: Math.floor(e.x) + 0.5, y: Math.floor(e.y) + 0.5 }
    const { ancho, alto } = editor.documento
    if (p.x < 0 || p.y < 0 || p.x > ancho || p.y > alto) return
    if (i >= 0) arrastrada = i
    else if (editor.muestras.length >= MAX_MUESTRAS) return editor.avisar(`Como máximo ${MAX_MUESTRAS} puntos de muestra.`)
    else {
      arrastrada = editor.muestras.length
      editor.fijarMuestras([...editor.muestras, p])
    }
  },
  alMover(editor, e) {
    if (arrastrada < 0) return
    const { ancho, alto } = editor.documento
    const p = { x: Math.min(ancho - 0.5, Math.max(0.5, Math.floor(e.x) + 0.5)), y: Math.min(alto - 0.5, Math.max(0.5, Math.floor(e.y) + 0.5)) }
    editor.fijarMuestras(editor.muestras.map((v, i) => (i === arrastrada ? p : v)))
  },
  alSubir() { arrastrada = -1 },
  alCancelar() { arrastrada = -1 },
}

let regla: { extremo: 'a' | 'b'; fijo: Punto } | null = null

/** Distancia en píxeles y ángulo (positivo hacia arriba, como en Photoshop). */
export function medir(a: Punto, b: Punto) {
  const dx = b.x - a.x, dy = b.y - a.y
  return { dx, dy, distancia: Math.hypot(dx, dy), angulo: (Math.atan2(-dy, dx) * 180) / Math.PI }
}

export const reglaMedir: Herramienta = {
  id: 'regla',
  nombre: 'Regla',
  tecla: 'I',
  icono: Ruler,
  cursor: 'crosshair',
  ayuda: 'Arrastra para medir (Mayús: 45°). «Enderezar» gira la imagen para nivelar la línea.',
  opciones: [],
  alBajar(editor, e) {
    regla = null
    if (e.boton !== 0) return
    const m = editor.regla
    const t = 8 / editor.vista.escala
    if (m && Math.hypot(m.a.x - e.x, m.a.y - e.y) <= t) regla = { extremo: 'a', fijo: m.b }
    else if (m && Math.hypot(m.b.x - e.x, m.b.y - e.y) <= t) regla = { extremo: 'b', fijo: m.a }
    else {
      regla = { extremo: 'b', fijo: { x: e.x, y: e.y } }
      editor.fijarRegla(null)
    }
  },
  alMover(editor, e) {
    if (!regla) return
    const p = e.mayus ? limitarAngulo(regla.fijo, e) : { x: e.x, y: e.y }
    editor.fijarRegla(regla.extremo === 'a' ? { a: p, b: regla.fijo } : { a: regla.fijo, b: p })
  },
  alSubir() { regla = null },
  alCancelar() { regla = null },
  alTecla(editor, e) {
    if (e.key !== 'Escape' || !editor.regla) return false
    editor.fijarRegla(null)
    return true
  },
}

/** Los puntos de muestra y la línea de la regla, sobre el lienzo. */
export function dibujarMedidas(g: CanvasRenderingContext2D, editor: Editor, v: { escala: number; x: number; y: number }): void {
  const herramienta = editor.herramientaId
  const px = (p: Punto) => ({ x: p.x * v.escala + v.x, y: p.y * v.escala + v.y })
  g.save()
  if (herramienta === 'muestra-color' || herramienta === 'cuentagotas') {
    editor.muestras.forEach((p, i) => {
      const s = px(p)
      for (const [color, ancho] of [['#000000', 3], ['#ffffff', 1]] as const) {
        g.strokeStyle = color
        g.lineWidth = ancho
        g.beginPath()
        g.arc(s.x, s.y, 5, 0, Math.PI * 2)
        g.moveTo(s.x - 9, s.y)
        g.lineTo(s.x + 9, s.y)
        g.moveTo(s.x, s.y - 9)
        g.lineTo(s.x, s.y + 9)
        g.stroke()
      }
      g.font = '11px system-ui'
      g.lineWidth = 3
      g.strokeStyle = '#000000'
      g.strokeText(String(i + 1), s.x + 8, s.y - 6)
      g.fillStyle = '#ffffff'
      g.fillText(String(i + 1), s.x + 8, s.y - 6)
    })
  }
  const m = editor.regla
  if (m && herramienta === 'regla') {
    const a = px(m.a), b = px(m.b)
    for (const [color, ancho] of [['#000000', 3], ['#ffffff', 1]] as const) {
      g.strokeStyle = color
      g.lineWidth = ancho
      g.beginPath()
      g.moveTo(a.x, a.y)
      g.lineTo(b.x, b.y)
      for (const p of [a, b]) {
        g.moveTo(p.x - 5, p.y)
        g.lineTo(p.x + 5, p.y)
        g.moveTo(p.x, p.y - 5)
        g.lineTo(p.x, p.y + 5)
      }
      g.stroke()
    }
  }
  g.restore()
}
