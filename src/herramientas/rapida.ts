// Selección rápida: se pinta y la selección crece hasta los bordes.
import { IconoSeleccionRapida } from './iconos.ts'
import { modoDeTeclas, type ModoSeleccion, type Seleccion } from '../seleccion/mascara.ts'
import { seleccionarRapida } from '../seleccion/rapida.ts'
import { muestraDeImagen, opcionModo } from './comunSeleccion.ts'
import type { Editor } from '../nucleo/editor.ts'
import type { Documento, Punto } from '../nucleo/tipos.ts'
import type { Herramienta } from './tipos.ts'

interface Estado {
  doc: Documento
  modo: ModoSeleccion
  imagen: ImageData
  marcas: Uint8Array
  datos: Uint8Array
  ultimo: Punto
}

let estado: Estado | null = null

function tocar(editor: Editor, e: Estado, p: Punto): void {
  const radio = editor.opcion<number>('tamano', 'rapida') / 2
  const zona = seleccionarRapida(e.imagen, p, radio, e.marcas)
  if (!zona) return
  const base = e.modo === 'reemplazar' ? null : e.doc.seleccion?.datos
  const ancho = e.doc.ancho
  for (let y = zona.y; y < zona.y + zona.alto; y++) {
    for (let i = y * ancho + zona.x, fin = i + zona.ancho; i < fin; i++) {
      if (!e.marcas[i]) continue
      e.datos[i] = e.modo === 'restar' ? 0 : Math.max(base?.[i] ?? 0, 255)
    }
  }
}

const vista = (editor: Editor, e: Estado) => {
  // Un envoltorio nuevo en cada paso para que el contorno se redibuje.
  const seleccion: Seleccion = { ancho: e.doc.ancho, alto: e.doc.alto, datos: e.datos }
  editor.previsualizar({ ...e.doc, seleccion }, null)
}

const opcion = opcionModo.tipo === 'botones'
  ? { ...opcionModo, valores: opcionModo.valores.filter((v) => v.valor !== 'intersecar') }
  : opcionModo

export const rapida: Herramienta = {
  id: 'rapida',
  nombre: 'Selección rápida',
  tecla: 'W',
  icono: IconoSeleccionRapida,
  cursor: 'crosshair',
  pincel: true,
  ayuda: 'Pinta sobre lo que quieres: la selección crece hasta los bordes. Alt resta.',
  opciones: [
    opcion,
    { tipo: 'numero', clave: 'tamano', etiqueta: 'Tamaño', min: 1, max: 500, sufijo: 'px', porDefecto: 30 },
    { tipo: 'casilla', clave: 'todas', etiqueta: 'Muestrear todas las capas', porDefecto: false },
  ],
  alBajar(editor, e) {
    estado = null
    if (e.boton !== 0) return
    const doc = editor.documento
    const todas = editor.opcion<boolean>('todas', 'rapida')
    if (!todas && editor.capaActiva.tipo === 'ajuste') {
      return editor.avisar('Una capa de ajuste no tiene píxeles. Activa «Muestrear todas las capas» o elige otra capa.')
    }
    const elegido = editor.opcion<string>('modo', 'rapida') as ModoSeleccion
    const modo = modoDeTeclas(elegido, e.mayus, e.alt) === 'intersecar' ? 'sumar' : modoDeTeclas(elegido, e.mayus, e.alt)
    const datos = modo === 'reemplazar' || !doc.seleccion ? new Uint8Array(doc.ancho * doc.alto) : doc.seleccion.datos.slice()
    estado = {
      doc, modo, datos, marcas: new Uint8Array(doc.ancho * doc.alto),
      imagen: muestraDeImagen(doc, todas).completa(), ultimo: { x: e.x, y: e.y },
    }
    tocar(editor, estado, e)
    vista(editor, estado)
  },
  alMover(editor, e) {
    if (!estado) return
    const paso = Math.max(2, editor.opcion<number>('tamano', 'rapida') / 2)
    const d = Math.hypot(e.x - estado.ultimo.x, e.y - estado.ultimo.y)
    if (d < paso / 2) return
    const n = Math.ceil(d / paso)
    for (let i = 1; i <= n; i++) {
      tocar(editor, estado, { x: estado.ultimo.x + ((e.x - estado.ultimo.x) * i) / n, y: estado.ultimo.y + ((e.y - estado.ultimo.y) * i) / n })
    }
    estado.ultimo = { x: e.x, y: e.y }
    vista(editor, estado)
  },
  alSubir(editor) {
    if (!estado) return
    const { doc, datos, modo } = estado
    estado = null
    const seleccion = datos.some((v) => v) ? { ancho: doc.ancho, alto: doc.alto, datos } : null
    editor.descartarPrevia()
    editor.fijarSeleccion(seleccion, 'Selección rápida')
    // Como en Photoshop, tras la primera pincelada se pasa a sumar.
    if (modo === 'reemplazar' && seleccion && editor.opcion<string>('modo', 'rapida') === 'reemplazar') editor.fijarOpcion('modo', 'sumar', 'rapida')
  },
  alCancelar() { estado = null },
  dibujarGuia(g, editor, v, puntero) {
    if (!puntero) return
    const radio = (editor.opcion<number>('tamano', 'rapida') / 2) * v.escala
    for (const [color, r] of [['#000000', radio + 1], ['#ffffff', radio]] as const) {
      g.strokeStyle = color
      g.lineWidth = 1
      g.beginPath()
      g.arc(puntero.x * v.escala + v.x, puntero.y * v.escala + v.y, Math.max(1, r), 0, Math.PI * 2)
      g.stroke()
    }
  },
}
