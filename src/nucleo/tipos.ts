import type { Seleccion } from '../seleccion/mascara.ts'
import type { ModoFusion } from '../capas/modos.ts'
import type { Ajuste } from '../capas/ajustes.ts'
import type { Estilos } from '../capas/estilos.ts'
import type { Matriz } from '../imagen/geometria.ts'
import type { DatosForma, MascaraVectorial, TrazadoGuardado } from '../trazado/tipos.ts'

export interface Punto { x: number; y: number }
export interface Rect { x: number; y: number; ancho: number; alto: number }

export interface DatosTexto {
  contenido: string
  fuente: string
  tamano: number
  color: string
  negrita: boolean
  cursiva: boolean
  // Lo siguiente es opcional: ausente significa el valor por defecto.
  vertical?: boolean
  alineacion?: Alineado
  /** Distancia entre líneas en píxeles; ausente es automático (125 % del tamaño). */
  interlineado?: number
  /** Espaciado entre letras en milésimas de la altura del tipo. */
  espaciado?: number
  /** Escala horizontal en porcentaje. */
  escalaH?: number
  subrayado?: boolean
  tachado?: boolean
  /** Texto de párrafo: la caja donde se ajustan las líneas. */
  caja?: { ancho: number; alto: number }
}

export type Alineado = 'izquierda' | 'centro' | 'derecha' | 'justificada'

/** Máscara de capa: el valor está en el canal alfa (ver capas/mascara.ts). */
export interface Mascara {
  readonly lienzo: HTMLCanvasElement
  readonly x: number
  readonly y: number
  readonly activa: boolean
  /** Valor fuera del lienzo de la máscara. */
  readonly fondo: 0 | 255
  /** Solo en vistas previas: transformación que se aplica al dibujarla. */
  readonly matriz?: Matriz
}

/**
 * Una capa es inmutable: su lienzo nunca se modifica después de entrar en el
 * documento. Para pintar se copia, y el historial comparte los lienzos sin cambios.
 */
export interface Capa {
  readonly id: string
  readonly nombre: string
  readonly lienzo: HTMLCanvasElement
  readonly x: number
  readonly y: number
  readonly visible: boolean
  readonly opacidad: number
  readonly bloqueada: boolean
  readonly modo: ModoFusion
  readonly mascara?: Mascara
  /**
   * Ausente en las capas de píxeles (y de texto). Los grupos y las capas de ajuste
   * no tienen píxeles propios: su `lienzo` es un marcador vacío compartido.
   */
  readonly tipo?: 'grupo' | 'ajuste'
  /** Id del grupo que la contiene; ausente en la raíz. */
  readonly padre?: string
  /** Grupos: verdadero o ausente es «Pasar a través»; falso aísla el grupo y usa `modo`. */
  readonly pasar?: boolean
  /** Grupos: plegado al abrir el proyecto. Mientras se edita manda el editor. */
  readonly plegado?: boolean
  /** Solo en capas de ajuste. */
  readonly ajuste?: Ajuste
  /** Solo en capas de píxeles o texto. */
  readonly estilos?: Estilos
  /** Presente solo en las capas de texto todavía editables. */
  readonly texto?: DatosTexto
  /** Capa de forma: sus píxeles se dibujan a partir de estos datos vectoriales. */
  readonly forma?: DatosForma
  readonly mascaraVectorial?: MascaraVectorial
  /** Máscara de recorte: solo se ve donde tiene píxeles la capa base de debajo. */
  readonly recorte?: boolean
  /** Solo en vistas previas: píxeles que se dibujan transformados sobre los de la capa. */
  readonly flotante?: { readonly lienzo: HTMLCanvasElement; readonly x: number; readonly y: number; readonly matriz: Matriz }
}

export interface Documento {
  readonly ancho: number
  readonly alto: number
  /**
   * Lista plana: la posición 0 es la capa del fondo. Cada grupo va justo encima de
   * todo su contenido (ver capas/arbol.ts).
   */
  readonly capas: readonly Capa[]
  readonly activaId: string
  /** Máscara del tamaño del documento; ausente o null si no hay selección. */
  readonly seleccion?: Seleccion | null
  /** Máscara rápida activa: lo que se pinta con el pincel será la selección. */
  readonly mascaraRapida?: Uint8Array | null
  readonly selecciones?: readonly SeleccionGuardada[]
  readonly guias?: readonly Guia[]
  readonly trazados?: readonly TrazadoGuardado[]
  /** El elegido en el panel Trazados; ausente o null si ninguno. */
  readonly trazadoActivo?: string | null
}

/** `angulo` (grados) gira la vista sin tocar la imagen; ausente es 0. */
export interface Vista { escala: number; x: number; y: number; angulo?: number }

/** Guía del documento: vertical en x = posicion u horizontal en y = posicion. */
export interface Guia { readonly eje: 'v' | 'h'; readonly posicion: number }

export interface SeleccionGuardada { readonly nombre: string; readonly seleccion: Seleccion }
