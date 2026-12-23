import type { Histograma } from './proceso.ts'
import type { Parametros } from './tipos.ts'

export type Peticion =
  | { tipo: 'cargar'; datos: Uint8ClampedArray; ancho: number; alto: number; mascara?: Uint8Array }
  | { tipo: 'previa'; id: number; filtroId: string; parametros: Parametros }
  | { tipo: 'final'; id: number; filtroId: string; parametros: Parametros; datos: Uint8ClampedArray; ancho: number; alto: number; mascara?: Uint8Array }

export type Respuesta =
  | { tipo: 'histograma'; histograma: Histograma }
  | { tipo: 'resultado'; id: number; datos: Uint8ClampedArray }
  | { tipo: 'error'; mensaje: string }
