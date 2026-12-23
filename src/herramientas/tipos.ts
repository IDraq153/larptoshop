import type { LucideIcon } from 'lucide-react'
import type { Editor } from '../nucleo/editor.ts'
import type { Punto, Vista } from '../nucleo/tipos.ts'

export type ValorOpcion = number | string | boolean

export type DefOpcion =
  { visible?: (opciones: Record<string, ValorOpcion>) => boolean }
  & (
    | { tipo: 'numero'; clave: string; etiqueta: string; min: number; max: number; sufijo?: string; porDefecto: number }
    | { tipo: 'casilla'; clave: string; etiqueta: string; porDefecto: boolean }
    /** Abre el selector de puntas; el valor es el preajuste elegido. */
    | { tipo: 'punta'; clave: string; etiqueta: string; porDefecto: string }
    /** Muestra que abre el editor de degradados. */
    | { tipo: 'degradado'; clave: string; etiqueta: string; porDefecto: string }
    /** Selector de motivo de relleno. */
    | { tipo: 'motivo'; clave: string; etiqueta: string; porDefecto: string }
    | { tipo: 'lista'; clave: string; etiqueta: string; valores: { valor: string; nombre: string }[]; porDefecto: string }
    /** Opción excluyente con un botón con icono por valor. */
    | { tipo: 'botones'; clave: string; etiqueta: string; valores: { valor: string; nombre: string; icono: LucideIcon }[]; porDefecto: string }
  )

export interface EventoPuntero {
  /** Coordenadas del documento. */
  x: number
  y: number
  /** Coordenadas de pantalla, relativas al área del lienzo. */
  sx: number
  sy: number
  mayus: boolean
  alt: boolean
  /** Ctrl (o Cmd). */
  ctrl?: boolean
  /** Presión (0–1) de un lápiz óptico; ausente con ratón o dedo. */
  presion?: number
  /** Espacio pulsado durante el gesto. */
  espacio?: boolean
  /** Pulsaciones seguidas en el mismo sitio: 2 es un doble clic. */
  clics?: number
  boton: number
}

export interface Herramienta {
  id: string
  nombre: string
  tecla: string
  icono: LucideIcon
  cursor: string
  ayuda: string
  opciones: DefOpcion[]
  /** Pinta con un pincel redondo: [ y ] cambian su tamaño. */
  pincel?: boolean
  /** Comparte las opciones de otra herramienta (las variantes de Texto). */
  opcionesDe?: string
  /** Alt toma un color con el cuentagotas, como en el pincel. */
  altToma?: boolean
  alBajar(editor: Editor, e: EventoPuntero): void
  alMover(editor: Editor, e: EventoPuntero): void
  alSubir(editor: Editor, e: EventoPuntero): void
  alCancelar(editor: Editor): void
  /** Puntero en movimiento sin botón pulsado (línea elástica de los lazos). */
  alPasar?(editor: Editor, e: EventoPuntero): void
  /** Teclas con una operación a medias; devuelve true si la atendió. */
  alTecla?(editor: Editor, e: { key: string; shiftKey: boolean }): boolean
  alSoltarTecla?(editor: Editor, e: { key: string }): void
  /** Al cambiar de herramienta o de documento: descarta lo que quede a medias. */
  /** Hay una operación de varios clics a medias. */
  /** Pincel, lápiz y borrador: pintar a lo largo de unas líneas (contornear un trazado). */
  contornear?(editor: Editor, lineas: readonly (readonly Punto[])[], etiqueta: string): void
  enCurso?(): boolean
  alSalir?(editor: Editor): void
  /** Cursor según el punto del documento que se señala. */
  cursorEn?(editor: Editor, puntero: Punto): string
  /** Dibuja ayudas sobre el lienzo, en coordenadas de pantalla. */
  dibujarGuia?(g: CanvasRenderingContext2D, editor: Editor, vista: Vista, puntero: Punto | null): void
}
