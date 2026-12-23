// Selecciones por forma: rectangular, elíptica, fila única y columna única.
import { CircleDashed, SeparatorHorizontal, SeparatorVertical, SquareDashed, type LucideIcon } from 'lucide-react'
import { modoDeTeclas, type ModoSeleccion, type Seleccion } from '../seleccion/mascara.ts'
import { seleccionElipse, seleccionRect } from '../seleccion/formas.ts'
import { rectDeSeleccion, type EstiloSeleccion } from '../seleccion/arrastre.ts'
import {
  aplicarSeleccion, arrastreDeContorno, dentroDeSeleccion, opcionCalado, opcionModo, opcionSuavizado,
} from './comunSeleccion.ts'
import { ajustarPunto } from './imanes.ts'
import type { Punto, Rect, Vista } from '../nucleo/tipos.ts'
import type { DefOpcion, Herramienta, ValorOpcion } from './tipos.ts'

/** Recorrido mínimo en pantalla para que un arrastre no cuente como clic. */
const UMBRAL = 3

const conMedidas = (o: Record<string, ValorOpcion>) => o.estilo !== 'normal'
const opcionesEstilo: DefOpcion[] = [
  { tipo: 'lista', clave: 'estilo', etiqueta: 'Estilo', porDefecto: 'normal', valores: [
    { valor: 'normal', nombre: 'Normal' }, { valor: 'proporcion', nombre: 'Proporción fija' }, { valor: 'tamano', nombre: 'Tamaño fijo' },
  ] },
  { tipo: 'numero', clave: 'ancho', etiqueta: 'Ancho', min: 1, max: 8192, porDefecto: 1, visible: conMedidas },
  { tipo: 'numero', clave: 'alto', etiqueta: 'Alto', min: 1, max: 8192, porDefecto: 1, visible: conMedidas },
]

interface Estado {
  modo: ModoSeleccion
  inicio: Punto
  inicioPantalla: Punto
  ultimo: Punto
  rect: Rect | null
  arrastrado: boolean
  /** Mayús y Alt solo cambian la forma si se pulsan (o se vuelven a pulsar) al arrastrar. */
  mayusLibre: boolean
  altLibre: boolean
  contorno: ReturnType<typeof arrastreDeContorno> | null
}

type Forma = 'rect' | 'elipse' | 'fila' | 'columna'

function herramientaDeFormaSeleccion(
  base: Pick<Herramienta, 'id' | 'nombre' | 'tecla' | 'ayuda'> & { icono: LucideIcon }, forma: Forma,
): Herramienta {
  let estado: Estado | null = null
  const linea = forma === 'fila' || forma === 'columna'

  const rectDeLinea = (p: Punto, ancho: number, alto: number): Rect => forma === 'fila'
    ? { x: 0, y: Math.min(alto - 1, Math.max(0, Math.floor(p.y))), ancho, alto: 1 }
    : { x: Math.min(ancho - 1, Math.max(0, Math.floor(p.x))), y: 0, ancho: 1, alto }

  return {
    ...base,
    cursor: 'crosshair',
    opciones: [
      opcionModo, opcionCalado,
      ...(forma === 'elipse' ? [opcionSuavizado] : []),
      ...(linea ? [] : opcionesEstilo),
    ],
    alBajar(editor, e) {
      estado = null
      if (e.boton !== 0) return
      const modo = modoDeTeclas(editor.opcion<string>('modo', base.id) as ModoSeleccion, e.mayus, e.alt)
      const contorno = modo === 'reemplazar' && dentroDeSeleccion(editor.documento, e) ? arrastreDeContorno(editor, e) : null
      const inicio = contorno || linea ? { x: e.x, y: e.y } : ajustarPunto(editor, e)
      estado = {
        modo, inicio, ultimo: { x: e.x, y: e.y }, inicioPantalla: { x: e.sx, y: e.sy },
        rect: null, arrastrado: false, mayusLibre: !e.mayus, altLibre: !e.alt, contorno,
      }
      if (linea && !contorno) {
        estado.rect = rectDeLinea(e, editor.documento.ancho, editor.documento.alto)
        estado.arrastrado = true
      }
      editor.repintarVista()
    },
    alMover(editor, e) {
      if (!estado) return
      if (!e.mayus) estado.mayusLibre = true
      if (!e.alt) estado.altLibre = true
      if (Math.hypot(e.sx - estado.inicioPantalla.x, e.sy - estado.inicioPantalla.y) >= UMBRAL) estado.arrastrado = true
      if (estado.contorno) {
        if (estado.arrastrado) estado.contorno.mover(e)
        return
      }
      // Espacio recoloca lo que se está dibujando, sin cambiar su forma.
      if (e.espacio) {
        estado.inicio = { x: estado.inicio.x + e.x - estado.ultimo.x, y: estado.inicio.y + e.y - estado.ultimo.y }
      }
      estado.ultimo = { x: e.x, y: e.y }
      const o = editor.opciones[base.id]
      if (linea) estado.rect = rectDeLinea(e, editor.documento.ancho, editor.documento.alto)
      else {
        const fin = e.ctrl ? e : ajustarPunto(editor, e)
        estado.rect = rectDeSeleccion(estado.inicio, fin, {
          estilo: o.estilo as EstiloSeleccion, ancho: o.ancho as number, alto: o.alto as number,
          cuadrado: e.mayus && estado.mayusLibre, centro: e.alt && estado.altLibre,
        })
      }
      editor.repintarVista()
    },
    alSubir(editor) {
      if (!estado) return
      const { modo, arrastrado, contorno, inicio } = estado
      let { rect } = estado
      estado = null
      const { ancho, alto } = editor.documento
      const o = editor.opciones[base.id]
      if (contorno) {
        if (contorno.movido) return contorno.soltar()
        contorno.cancelar()
      }
      // Con tamaño fijo, un clic coloca el marco.
      if (!arrastrado && o.estilo === 'tamano' && !contorno) {
        rect = rectDeSeleccion(inicio, inicio, { estilo: 'tamano', ancho: o.ancho as number, alto: o.alto as number, cuadrado: false, centro: false })
      } else if (!arrastrado) {
        // Un clic sin arrastrar deselecciona (solo en modo de selección nueva).
        if (modo === 'reemplazar') editor.deseleccionar()
        editor.repintarVista()
        return
      }
      if (!rect) return
      const nueva: Seleccion | null = forma === 'elipse' ? seleccionElipse(ancho, alto, rect) : seleccionRect(ancho, alto, rect)
      aplicarSeleccion(editor, base.id, nueva, modo, base.nombre)
    },
    alCancelar(editor) {
      estado?.contorno?.cancelar()
      estado = null
      editor.repintarVista()
    },
    dibujarGuia(g, _, vista: Vista) {
      if (!estado?.arrastrado || estado.contorno || !estado.rect) return
      const r = estado.rect
      const x = r.x * vista.escala + vista.x, y = r.y * vista.escala + vista.y
      const w = r.ancho * vista.escala, h = r.alto * vista.escala
      g.save()
      g.beginPath()
      if (forma === 'elipse') g.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2)
      else g.rect(x, y, w, h)
      g.lineWidth = 1
      g.strokeStyle = '#000000'
      g.stroke()
      g.setLineDash([4, 4])
      g.strokeStyle = '#ffffff'
      g.stroke()
      g.restore()
    },
  }
}

const AYUDA = 'Arrastra. Al empezar: Mayús suma, Alt resta. Al arrastrar: Mayús proporción, Alt desde el centro, Espacio recoloca.'

export const seleccionRectangular = herramientaDeFormaSeleccion(
  { id: 'sel-rect', nombre: 'Selección rectangular', tecla: 'M', icono: SquareDashed, ayuda: AYUDA }, 'rect')
export const seleccionEliptica = herramientaDeFormaSeleccion(
  { id: 'sel-elipse', nombre: 'Selección elíptica', tecla: 'M', icono: CircleDashed, ayuda: AYUDA }, 'elipse')
export const seleccionFila = herramientaDeFormaSeleccion(
  { id: 'sel-fila', nombre: 'Fila única', tecla: 'M', icono: SeparatorHorizontal, ayuda: 'Clic selecciona una fila de 1 px.' }, 'fila')
export const seleccionColumna = herramientaDeFormaSeleccion(
  { id: 'sel-columna', nombre: 'Columna única', tecla: 'M', icono: SeparatorVertical, ayuda: 'Clic selecciona una columna de 1 px.' }, 'columna')
