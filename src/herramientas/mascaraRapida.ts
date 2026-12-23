// Máscara rápida: el pincel y el borrador pintan la selección. Negro protege
// (se ve el velo), blanco selecciona; el borrador selecciona.
import { Brush } from 'lucide-react'
import { grisDeColor } from '../capas/mascara.ts'
import { contexto, crearLienzo } from '../nucleo/lienzo.ts'
import type { Editor } from '../nucleo/editor.ts'
import type { Punto } from '../nucleo/tipos.ts'
import type { Herramienta } from './tipos.ts'

/** Color del velo sobre lo no seleccionado. */
const VELO = [230, 60, 60] as const
const OPACIDAD_VELO = 0.5

let trazo: { lienzo: HTMLCanvasElement; ultimo: Punto; gris: number; tamano: number; dureza: number; herramienta: string } | null = null

/** El velo como lienzo: alfa proporcional a lo que NO está seleccionado. */
const velos = new WeakMap<Uint8Array, HTMLCanvasElement>()

function veloDe(datos: Uint8Array, ancho: number, alto: number): HTMLCanvasElement {
  let l = velos.get(datos)
  if (l) return l
  l = crearLienzo(ancho, alto)
  const g = contexto(l, true)
  const img = g.createImageData(ancho, alto)
  for (let i = 0; i < datos.length; i++) {
    const p = i * 4
    img.data[p] = VELO[0]
    img.data[p + 1] = VELO[1]
    img.data[p + 2] = VELO[2]
    img.data[p + 3] = 255 - datos[i]
  }
  g.putImageData(img, 0, 0)
  velos.set(datos, l)
  return l
}

/** Pinta el velo de la máscara rápida (con el trazo en curso) en la vista. */
export function dibujarVelo(g: CanvasRenderingContext2D, editor: Editor, x: number, y: number, escala: number): void {
  const doc = editor.visible
  if (!doc.mascaraRapida) return
  g.save()
  g.globalAlpha = OPACIDAD_VELO
  g.drawImage(trazo?.lienzo ?? veloDe(doc.mascaraRapida, doc.ancho, doc.alto), x, y, doc.ancho * escala, doc.alto * escala)
  g.restore()
}

function sellar(p: Punto): void {
  const t = trazo!
  const g = contexto(t.lienzo)
  const r = t.tamano / 2
  const radial = g.createRadialGradient(p.x, p.y, r * Math.min(0.99, t.dureza), p.x, p.y, r)
  radial.addColorStop(0, '#000')
  radial.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = radial
  g.beginPath()
  g.arc(p.x, p.y, r, 0, Math.PI * 2)
  // El alfa del velo se acerca a (1 − gris): primero se quita y luego se suma lo que toca.
  g.globalCompositeOperation = 'destination-out'
  g.fill()
  const alfa = 1 - t.gris / 255
  if (alfa > 0) {
    const suma = g.createRadialGradient(p.x, p.y, r * Math.min(0.99, t.dureza), p.x, p.y, r)
    const color = VELO.join(',')
    suma.addColorStop(0, `rgba(${color},${alfa})`)
    suma.addColorStop(1, `rgba(${color},0)`)
    g.fillStyle = suma
    g.globalCompositeOperation = 'lighter'
    g.fill()
  }
  g.globalCompositeOperation = 'source-over'
}

function seguir(editor: Editor, p: Punto): void {
  const t = trazo!
  const paso = Math.max(0.5, t.tamano * 0.1)
  const d = Math.hypot(p.x - t.ultimo.x, p.y - t.ultimo.y)
  for (let k = paso; k <= d; k += paso) sellar({ x: t.ultimo.x + ((p.x - t.ultimo.x) * k) / d, y: t.ultimo.y + ((p.y - t.ultimo.y) * k) / d })
  if (d >= paso) t.ultimo = { x: p.x, y: p.y }
  editor.repintarVista()
}

export const pincelMascaraRapida: Herramienta = {
  id: 'mascara-rapida',
  nombre: 'Máscara rápida',
  tecla: '',
  icono: Brush,
  cursor: 'crosshair',
  pincel: true,
  ayuda: 'Negro protege, blanco selecciona. Q vuelve a la selección.',
  opciones: [],
  alBajar(editor, e) {
    trazo = null
    const doc = editor.documento
    if (e.boton !== 0 || !doc.mascaraRapida) return
    const h = editor.herramientaId
    if (h !== 'pincel' && h !== 'borrador') return editor.avisar('En Máscara rápida usa el pincel o el borrador (Q para salir).')
    const lienzo = crearLienzo(doc.ancho, doc.alto)
    contexto(lienzo).drawImage(veloDe(doc.mascaraRapida, doc.ancho, doc.alto), 0, 0)
    trazo = {
      lienzo, herramienta: h, ultimo: { x: e.x, y: e.y },
      gris: h === 'borrador' ? 255 : grisDeColor(editor.primario),
      tamano: editor.opcion<number>('tamano', h), dureza: editor.opcion<number>('dureza', h) / 100,
    }
    sellar(e)
    editor.repintarVista()
  },
  alMover(editor, e) {
    if (trazo) seguir(editor, e)
  },
  alSubir(editor) {
    if (!trazo) return
    const { lienzo, herramienta } = trazo
    const doc = editor.documento
    const d = contexto(lienzo, true).getImageData(0, 0, doc.ancho, doc.alto).data
    const datos = new Uint8Array(doc.ancho * doc.alto)
    for (let i = 0; i < datos.length; i++) datos[i] = 255 - d[i * 4 + 3]
    trazo = null
    editor.confirmar(herramienta === 'borrador' ? 'Borrar en máscara rápida' : 'Pintar máscara rápida', { ...doc, mascaraRapida: datos }, null)
    editor.repintarVista()
  },
  alCancelar(editor) {
    trazo = null
    editor.repintarVista()
  },
  dibujarGuia(g, editor, v, puntero) {
    const h = editor.herramientaId
    if (!puntero || (h !== 'pincel' && h !== 'borrador')) return
    const radio = (editor.opcion<number>('tamano', h) / 2) * v.escala
    for (const [color, r] of [['#000000', radio + 1], ['#ffffff', radio]] as const) {
      g.strokeStyle = color
      g.lineWidth = 1
      g.beginPath()
      g.arc(puntero.x * v.escala + v.x, puntero.y * v.escala + v.y, Math.max(1, r), 0, Math.PI * 2)
      g.stroke()
    }
  },
}
