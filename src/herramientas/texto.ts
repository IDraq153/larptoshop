// Las cuatro herramientas de texto: horizontal, vertical y sus máscaras.
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Type } from 'lucide-react'
import { FUENTES } from '../nucleo/texto.ts'
import { modoDeTeclas } from '../seleccion/mascara.ts'
import { IconoMascaraTexto, IconoMascaraTextoVertical, IconoTextoVertical } from './iconos.ts'
import type { Punto, Vista } from '../nucleo/tipos.ts'
import type { DefOpcion, Herramienta } from './tipos.ts'

/** Arrastre en pantalla a partir del cual se crea una caja de párrafo. */
const UMBRAL = 6

const oculta = () => false
const opciones: DefOpcion[] = [
  { tipo: 'lista', clave: 'fuente', etiqueta: 'Fuente', valores: FUENTES, porDefecto: FUENTES[0].valor },
  { tipo: 'numero', clave: 'tamano', etiqueta: 'Tamaño', min: 8, max: 400, sufijo: 'px', porDefecto: 64 },
  { tipo: 'casilla', clave: 'negrita', etiqueta: 'Negrita', porDefecto: false },
  { tipo: 'casilla', clave: 'cursiva', etiqueta: 'Cursiva', porDefecto: false },
  {
    tipo: 'botones', clave: 'alineacion', etiqueta: 'Alineación', porDefecto: 'izquierda', valores: [
      { valor: 'izquierda', nombre: 'Alinear a la izquierda (arriba en vertical)', icono: AlignLeft },
      { valor: 'centro', nombre: 'Centrar', icono: AlignCenter },
      { valor: 'derecha', nombre: 'Alinear a la derecha (abajo en vertical)', icono: AlignRight },
      { valor: 'justificada', nombre: 'Justificar (texto de párrafo)', icono: AlignJustify },
    ],
  },
  // Se editan en el panel Carácter y párrafo. Interlineado 0 es automático.
  { tipo: 'numero', clave: 'interlineado', etiqueta: 'Interlineado', min: 0, max: 1000, porDefecto: 0, visible: oculta },
  { tipo: 'numero', clave: 'espaciado', etiqueta: 'Espaciado', min: -200, max: 1000, porDefecto: 0, visible: oculta },
  { tipo: 'numero', clave: 'escalaH', etiqueta: 'Escala horizontal', min: 10, max: 500, porDefecto: 100, visible: oculta },
  { tipo: 'casilla', clave: 'subrayado', etiqueta: 'Subrayado', porDefecto: false, visible: oculta },
  { tipo: 'casilla', clave: 'tachado', etiqueta: 'Tachado', porDefecto: false, visible: oculta },
]

function crear(
  base: Pick<Herramienta, 'id' | 'nombre' | 'icono' | 'ayuda'>, vertical: boolean, mascara: boolean,
): Herramienta {
  let arrastre: { inicio: Punto; fin: Punto; sx: number; sy: number } | null = null
  return {
    ...base,
    tecla: 'T',
    cursor: vertical ? 'vertical-text' : 'text',
    opciones,
    opcionesDe: 'texto',
    alBajar(_, e) {
      arrastre = e.boton === 0 ? { inicio: { x: e.x, y: e.y }, fin: { x: e.x, y: e.y }, sx: e.sx, sy: e.sy } : null
    },
    alMover(editor, e) {
      if (!arrastre) return
      arrastre.fin = { x: e.x, y: e.y }
      editor.repintarVista()
    },
    // Se abre al soltar para que el cuadro de texto conserve el foco.
    alSubir(editor, e) {
      const a = arrastre
      arrastre = null
      if (!a) return
      const caja = Math.abs(e.sx - a.sx) > UMBRAL && Math.abs(e.sy - a.sy) > UMBRAL ? {
        ancho: Math.round(Math.abs(e.x - a.inicio.x)), alto: Math.round(Math.abs(e.y - a.inicio.y)),
      } : undefined
      const punto = caja ? { x: Math.min(a.inicio.x, e.x), y: Math.min(a.inicio.y, e.y) } : { x: e.x, y: e.y }
      editor.abrirTexto(punto, {
        vertical, caja,
        mascara: mascara ? modoDeTeclas('reemplazar', e.mayus, e.alt) : undefined,
      })
    },
    alCancelar(editor) {
      arrastre = null
      editor.repintarVista()
    },
    dibujarGuia(g, _, v: Vista) {
      if (!arrastre) return
      const { inicio: a, fin: b } = arrastre
      g.save()
      g.setLineDash([4, 3])
      g.strokeStyle = '#3f7fd6'
      g.strokeRect(a.x * v.escala + v.x, a.y * v.escala + v.y, (b.x - a.x) * v.escala, (b.y - a.y) * v.escala)
      g.restore()
    },
  }
}

export const texto = crear({ id: 'texto', nombre: 'Texto horizontal', icono: Type, ayuda: 'Clic para texto de punto, arrastra para texto de párrafo. Ctrl+Intro confirma; Esc cancela.' }, false, false)
export const textoVertical = crear({ id: 'texto-vertical', nombre: 'Texto vertical', icono: IconoTextoVertical, ayuda: 'Clic o arrastra para escribir en columnas, de derecha a izquierda.' }, true, false)
export const mascaraTexto = crear({ id: 'mascara-texto', nombre: 'Máscara de texto horizontal', icono: IconoMascaraTexto, ayuda: 'Escribe y confirma: queda una selección con la forma del texto.' }, false, true)
export const mascaraTextoVertical = crear({ id: 'mascara-texto-vertical', nombre: 'Máscara de texto vertical', icono: IconoMascaraTextoVertical, ayuda: 'Como la máscara horizontal, en columnas.' }, true, true)
