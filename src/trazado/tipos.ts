// Datos de las capas de forma, las máscaras vectoriales y los trazados del documento.
import type { Degradado, FormaDegradado } from '../nucleo/degradado.ts'
import type { Figura } from './figuras.ts'
import type { Trazado } from './modelo.ts'
import type { Mascara } from '../nucleo/tipos.ts'

export type FormaDeRelleno = Exclude<FormaDegradado, 'diamante'>

export type Relleno =
  | { readonly tipo: 'ninguno' }
  | { readonly tipo: 'color'; readonly color: string }
  /** Las paradas ya llevan colores concretos (sin «frontal» ni «fondo»). */
  | { readonly tipo: 'degradado'; readonly degradado: Degradado; readonly forma: FormaDeRelleno; readonly angulo: number }
  /** El motivo viaja con la capa: el proyecto no depende de los guardados en el navegador. */
  | { readonly tipo: 'motivo'; readonly lienzo: HTMLCanvasElement; readonly nombre: string }

export type PosicionContorno = 'interior' | 'centro' | 'exterior'
export type Guiones = 'continuo' | 'guiones' | 'puntos'

export interface Contorno {
  readonly color: string
  readonly grosor: number
  readonly posicion: PosicionContorno
  readonly guiones: Guiones
  readonly remate: 'butt' | 'round' | 'square'
  readonly union: 'miter' | 'round' | 'bevel'
}

export const CONTORNO_INICIAL: Contorno = { color: '#000000', grosor: 4, posicion: 'centro', guiones: 'continuo', remate: 'butt', union: 'miter' }

export interface DatosForma {
  readonly trazado: Trazado
  readonly relleno: Relleno
  readonly contorno: Contorno | null
  /** Presente mientras los anclas no se hayan editado a mano. */
  readonly figura?: Figura
}

export interface MascaraVectorial {
  readonly trazado: Trazado
  readonly activa: boolean
  /** El trazado convertido en máscara; se rehace al cambiarlo. */
  readonly raster: Mascara
}

export interface TrazadoGuardado {
  readonly id: string
  readonly nombre: string
  readonly trazado: Trazado
  /** El «Trazado en uso», temporal: se sustituye al empezar otro. */
  readonly enUso?: boolean
}
