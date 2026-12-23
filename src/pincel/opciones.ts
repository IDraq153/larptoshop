// Opciones comunes de las herramientas de pincel.
import { LISTA_MODOS, MODOS } from '../capas/modos.ts'
import type { DefOpcion } from '../herramientas/tipos.ts'
import { preajuste } from './puntas.ts'

const oculta = () => false

/** Punta y sus ajustes: se manejan en el selector de puntas, no en la barra. */
export const opcionesPunta: DefOpcion[] = [
  { tipo: 'punta', clave: 'punta', etiqueta: 'Punta', porDefecto: 'normal' },
  { tipo: 'numero', clave: 'espaciado', etiqueta: 'Espaciado', min: 1, max: 200, sufijo: '%', porDefecto: preajuste('normal').espaciado, visible: oculta },
  { tipo: 'numero', clave: 'angulo', etiqueta: 'Ángulo', min: -180, max: 180, sufijo: '°', porDefecto: 0, visible: oculta },
  { tipo: 'numero', clave: 'redondez', etiqueta: 'Redondez', min: 5, max: 100, sufijo: '%', porDefecto: 100, visible: oculta },
  { tipo: 'numero', clave: 'dispersion', etiqueta: 'Dispersión', min: 0, max: 500, sufijo: '%', porDefecto: 0, visible: oculta },
]

export const tamano = (porDefecto = 24): DefOpcion => ({ tipo: 'numero', clave: 'tamano', etiqueta: 'Tamaño', min: 1, max: 500, sufijo: 'px', porDefecto })
export const dureza = (porDefecto = 80): DefOpcion => ({ tipo: 'numero', clave: 'dureza', etiqueta: 'Dureza', min: 0, max: 100, sufijo: '%', porDefecto })
export const porcentaje = (clave: string, etiqueta: string, porDefecto: number, min = 1): DefOpcion =>
  ({ tipo: 'numero', clave, etiqueta, min, max: 100, sufijo: '%', porDefecto })
export const casilla = (clave: string, etiqueta: string, porDefecto = false): DefOpcion => ({ tipo: 'casilla', clave, etiqueta, porDefecto })
export const lista = (clave: string, etiqueta: string, porDefecto: string, valores: [string, string][]): DefOpcion =>
  ({ tipo: 'lista', clave, etiqueta, porDefecto, valores: valores.map(([valor, nombre]) => ({ valor, nombre })) })

export const opcionesPincel: DefOpcion[] = [tamano(), dureza(), ...opcionesPunta]

export const opacidad = porcentaje('opacidad', 'Opacidad', 100)
export const flujo = porcentaje('flujo', 'Flujo', 100)
export const suavizado = porcentaje('suavizado', 'Suavizado', 0, 0)
export const opcionesPresion: DefOpcion[] = [
  casilla('presionTamano', 'Presión: tamaño', true),
  casilla('presionOpacidad', 'Presión: opacidad', false),
]

/** Modos de fusión del pincel; `extra` (Detrás, Borrar) va detrás de Normal. */
export function opcionModoPincel(extra: [string, string][] = []): DefOpcion {
  const [normal, ...resto] = LISTA_MODOS.map((m): [string, string] => [MODOS[m].canvas, MODOS[m].nombre])
  return lista('modo', 'Modo', 'source-over', [normal, ...extra, ...resto])
}

export const opcionesTrazo: DefOpcion[] = [...opcionesPincel, opacidad]
