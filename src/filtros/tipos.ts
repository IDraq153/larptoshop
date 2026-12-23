// Contrato de los filtros y ajustes. Son funciones puras sobre datos RGBA, sin DOM.

export type DefParametro =
  | { tipo: 'numero'; clave: string; etiqueta: string; min: number; max: number; paso?: number; sufijo?: string; porDefecto: number }
  | { tipo: 'niveles'; clave: string }
  | { tipo: 'curvas'; clave: string }

export type Parametros = Record<string, unknown>

export interface Filtro {
  id: string
  nombre: string
  menu: 'Ajustes' | 'Filtros'
  /** Posición en el menú. */
  orden: number
  parametros: DefParametro[]
  /** Valores con los que se abre el diálogo, si no bastan los `porDefecto` numéricos. */
  iniciales?(): Parametros
  /** Verdadero si con estos valores la imagen no cambia. */
  neutro(p: Parametros): boolean
  /** El resultado puede salirse de los bordes de la capa (p. ej. un desenfoque). */
  expande?: boolean
  /** Adapta los parámetros en píxeles a una vista previa reducida por `factor`. */
  escalar?(p: Parametros, factor: number): Parametros
  /** Devuelve datos nuevos; nunca modifica la entrada. */
  aplicar(datos: Uint8ClampedArray, ancho: number, alto: number, p: Parametros): Uint8ClampedArray
}

export function valoresIniciales(f: Filtro): Parametros {
  const numeros = f.parametros.flatMap((d) => (d.tipo === 'numero' ? [[d.clave, d.porDefecto] as const] : []))
  return { ...Object.fromEntries(numeros), ...f.iniciales?.() }
}
