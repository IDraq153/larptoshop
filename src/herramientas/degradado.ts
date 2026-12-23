// Degradado: cinco formas entre las paradas del degradado elegido (grises en una máscara).
import { Blend, Circle, Diamond, FlipHorizontal2, Minus, Radar } from 'lucide-react'
import { conDestino } from '../capas/operaciones.ts'
import { marcarCambio } from '../capas/cambios.ts'
import { copiaEditable, type LienzoEditable } from '../capas/composicion.ts'
import { mascaraEditable } from '../capas/mascara.ts'
import { avisoTextoPixeles } from '../comandos/configuracion.ts'
import { contexto, crearLienzo } from '../nucleo/lienzo.ts'
import { pintarDegradado, tabla, type FormaDegradado } from '../nucleo/degradado.ts'
import { lienzoDeSeleccion } from '../seleccion/lienzo.ts'
import { casilla, opacidad, opcionModoPincel } from '../pincel/opciones.ts'
import type { Editor } from '../nucleo/editor.ts'
import type { Capa, Documento, Punto, Vista } from '../nucleo/tipos.ts'
import type { Herramienta } from './tipos.ts'

/** La vista previa se calcula reducida para que arrastrar siga siendo fluido. */
const PIXELES_PREVIA = 500_000

interface Estado {
  doc: Documento
  capa: Capa
  enMascara: boolean
  destino: LienzoEditable
  original: HTMLCanvasElement
  inicio: Punto
  fin: Punto
}

let estado: Estado | null = null

/** El degradado como lienzo, a escala `1 / paso`. En máscara, blanco con el gris aparte. */
function pintura(editor: Editor, e: Estado, paso: number): { forma: HTMLCanvasElement; valor: HTMLCanvasElement | null } {
  const ancho = Math.max(1, Math.ceil(e.doc.ancho / paso)), alto = Math.max(1, Math.ceil(e.doc.alto / paso))
  const o = <T extends string | boolean>(clave: string) => editor.opcion<T>(clave, 'degradado')
  const lut = tabla(editor.degradado, editor.primario, editor.secundario, o<boolean>('invertir'), o<boolean>('transparencia'))
  const imagen = new ImageData(ancho, alto)
  pintarDegradado(imagen.data, ancho, alto, o<string>('forma') as FormaDegradado, e.inicio, e.fin, lut, o<boolean>('tramado'), paso)
  const lienzo = (i: ImageData) => {
    const l = crearLienzo(ancho, alto)
    contexto(l).putImageData(i, 0, 0)
    return l
  }
  if (!e.enMascara) return { forma: lienzo(imagen), valor: null }
  const valor = new ImageData(ancho, alto)
  const d = imagen.data
  for (let i = 0; i < d.length; i += 4) {
    valor.data[i] = valor.data[i + 1] = valor.data[i + 2] = 255
    valor.data[i + 3] = ((0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) * d[i + 3]) / 255
  }
  return { forma: lienzo(imagen), valor: lienzo(valor) }
}

function dibujar(editor: Editor, e: Estado, final = false): void {
  const { doc, destino } = e
  const paso = final ? 1 : Math.max(1, Math.sqrt((doc.ancho * doc.alto) / PIXELES_PREVIA))
  const { forma, valor } = pintura(editor, e, paso)
  /** Lleva la imagen a tamaño de documento, limitada a la selección. */
  const aDocumento = (l: HTMLCanvasElement) => {
    if (paso === 1 && !doc.seleccion) return l
    const salida = crearLienzo(doc.ancho, doc.alto)
    const g = contexto(salida)
    g.drawImage(l, 0, 0, l.width * paso, l.height * paso)
    if (doc.seleccion) {
      g.globalCompositeOperation = 'destination-in'
      g.drawImage(lienzoDeSeleccion(doc.seleccion), 0, 0)
    }
    return salida
  }

  const g = contexto(destino.lienzo)
  g.save()
  g.clearRect(0, 0, destino.lienzo.width, destino.lienzo.height)
  g.drawImage(e.original, 0, 0)
  g.translate(-destino.x, -destino.y)
  g.globalAlpha = editor.opcion<number>('opacidad', 'degradado') / 100
  if (valor) {
    // En la máscara: antes × (1 − alfa) + gris × alfa.
    g.globalCompositeOperation = 'destination-out'
    g.drawImage(aDocumento(forma), 0, 0)
    g.globalCompositeOperation = 'lighter'
    g.drawImage(aDocumento(valor), 0, 0)
  } else {
    g.globalCompositeOperation = editor.opcion<string>('modo', 'degradado') as GlobalCompositeOperation
    g.drawImage(aDocumento(forma), 0, 0)
  }
  g.restore()
  marcarCambio(destino.lienzo)
  editor.previsualizar(conDestino(doc, e.capa, destino, e.enMascara))
}

export const degradado: Herramienta = {
  id: 'degradado',
  nombre: 'Degradado',
  tecla: 'G',
  icono: Blend,
  cursor: 'crosshair',
  altToma: true,
  ayuda: 'Arrastra para trazar el degradado (Mayús: 45°). En una máscara se usan sus grises.',
  opciones: [
    { tipo: 'degradado', clave: 'degradado', etiqueta: 'Degradado', porDefecto: '' },
    {
      tipo: 'botones', clave: 'forma', etiqueta: 'Forma', porDefecto: 'lineal', valores: [
        { valor: 'lineal', nombre: 'Lineal', icono: Minus }, { valor: 'radial', nombre: 'Radial', icono: Circle },
        { valor: 'angular', nombre: 'Angular', icono: Radar }, { valor: 'reflejado', nombre: 'Reflejado', icono: FlipHorizontal2 },
        { valor: 'diamante', nombre: 'De diamante', icono: Diamond },
      ],
    },
    opcionModoPincel([['destination-over', 'Detrás']]), opacidad,
    casilla('invertir', 'Invertir'), casilla('tramado', 'Tramado', true), casilla('transparencia', 'Transparencia', true),
  ],
  alBajar(editor, ev) {
    estado = null
    if (ev.boton !== 0 || !editor.puedeEditarActiva()) return
    const doc = editor.documento
    const capa = editor.capaActiva
    const mascara = editor.mascaraObjetivo
    const destino = mascara ? mascaraEditable(mascara, doc) : copiaEditable(capa, doc)
    if (!destino) return editor.avisar('La capa está demasiado lejos del lienzo. Acércala con la herramienta Mover.')
    const original = crearLienzo(destino.lienzo.width, destino.lienzo.height)
    contexto(original).drawImage(destino.lienzo, 0, 0)
    const punto = { x: ev.x, y: ev.y }
    estado = { doc, capa, enMascara: !!mascara, destino, original, inicio: punto, fin: punto }
  },
  alMover(editor, ev) {
    if (!estado) return
    let { x, y } = ev
    if (ev.mayus) {
      const dx = x - estado.inicio.x, dy = y - estado.inicio.y
      const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4)
      const largo = dx * Math.cos(a) + dy * Math.sin(a)
      x = estado.inicio.x + Math.cos(a) * largo
      y = estado.inicio.y + Math.sin(a) * largo
    }
    estado.fin = { x, y }
    if (Math.hypot(x - estado.inicio.x, y - estado.inicio.y) >= 1) dibujar(editor, estado)
    else editor.descartarPrevia()
  },
  alSubir(editor) {
    if (!estado) return
    const e = estado
    estado = null
    if (!editor.previa) return
    dibujar(editor, e, true)
    editor.confirmar('Degradado', editor.previa)
    editor.usarColor()
    if (e.capa.texto && !e.enMascara) editor.avisar(avisoTextoPixeles())
  },
  alCancelar() { estado = null },
  dibujarGuia(g, _, vista: Vista) {
    if (!estado) return
    g.save()
    g.beginPath()
    g.moveTo(estado.inicio.x * vista.escala + vista.x, estado.inicio.y * vista.escala + vista.y)
    g.lineTo(estado.fin.x * vista.escala + vista.x, estado.fin.y * vista.escala + vista.y)
    g.strokeStyle = '#000000'
    g.lineWidth = 3
    g.stroke()
    g.strokeStyle = '#ffffff'
    g.lineWidth = 1
    g.stroke()
    g.restore()
  },
}
