// Iconos propios, con el mismo trazo que los de Lucide.
import { createLucideIcon } from 'lucide-react'

type Nodo = [('path' | 'circle' | 'rect'), Record<string, string>]

function icono(nombre: string, nodos: Nodo[]) {
  return createLucideIcon(nombre, nodos.map(([etiqueta, atributos], i): Nodo => [etiqueta, { ...atributos, key: String(i) }]))
}
const d = (trazo: string): Nodo => ['path', { d: trazo }]
const punteado = (trazo: string): Nodo => ['path', { d: trazo, strokeDasharray: '2.5 3' }]

/** Pincel en diagonal, en la mitad superior derecha. */
const pincelito = [d('M21 3 12 12'), d('M12 11c-2.5 0-3.5 1.5-4 4-.3 1.4-1.3 2-2.5 2 1.5 2 7.5 2 8-3z')]

export const IconoSeleccionRapida = icono('seleccion-rapida', [
  ...pincelito, ['circle', { cx: '9', cy: '15', r: '7.5', strokeDasharray: '2.5 3' }],
])
export const IconoSustitucion = icono('sustitucion-color', [
  d('M14 2 8 8'), d('M8 7c-2 0-3 1-3.5 3S3.5 12 2.5 12c1 2 6 2 6.5-3'),
  ['rect', { x: '13', y: '13', width: '8', height: '8', rx: '1' }], d('M9 17h-4v-3'), d('M17 6h4v4'),
])
export const IconoMezclador = icono('pincel-mezclador', [
  ...pincelito, d('M6 3s-3 3.5-3 5.5a3 3 0 0 0 6 0C9 6.5 6 3 6 3z'),
])
export const IconoHistoria = icono('pincel-historia', [
  ...pincelito, d('M3 8a5 5 0 1 0 2-4'), d('M3 2v4h4'),
])
export const IconoBorradorFondos = icono('borrador-fondos', [
  d('m7 21-4-4a1.5 1.5 0 0 1 0-2l8-8a1.5 1.5 0 0 1 2 0l5 5a1.5 1.5 0 0 1 0 2l-7 7z'), d('M8 10l7 7'),
  punteado('M14 3h7v7'),
])
export const IconoBorradorMagico = icono('borrador-magico', [
  d('m7 21-4-4a1.5 1.5 0 0 1 0-2l8-8a1.5 1.5 0 0 1 2 0l5 5a1.5 1.5 0 0 1 0 2l-7 7z'), d('M8 10l7 7'),
  d('M18 2v6'), d('M15 5h6'), d('M5 4v3'), d('M3.5 5.5h3'),
])
export const IconoPuntual = icono('corrector-puntual', [
  d('m10 21 11-11a3.5 3.5 0 0 0-5-5L5 16a3.5 3.5 0 0 0 5 5z'), d('m10 11 5 5'),
  ['circle', { cx: '7', cy: '7', r: '5', strokeDasharray: '2.5 2.5' }],
])
export const IconoParche = icono('parche', [
  ['rect', { x: '4', y: '4', width: '16', height: '16', rx: '5' }], punteado('M8 8h8v8H8z'),
])
export const IconoOjosRojos = icono('ojos-rojos', [
  d('M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z'), ['circle', { cx: '12', cy: '12', r: '3', fill: 'currentColor' }],
  d('M12 2v2'), d('M19 4l-1 1.5'), d('M5 4l1 1.5'),
])
export const IconoTamponMotivo = icono('tampon-motivo', [
  d('M4 21h16'), d('M4 17v-3h16v3z'), d('M9 14V9a3 3 0 1 1 6 0v5'),
  d('M3 3h3v3H3z'), d('M18 3h3v3h-3z'), d('M18 9h3'), d('M3 9h3'),
])
export const IconoEsponja = icono('esponja', [
  ['rect', { x: '3', y: '8', width: '18', height: '12', rx: '4' }],
  ['circle', { cx: '8', cy: '13', r: '1' }], ['circle', { cx: '13', cy: '16', r: '1' }], ['circle', { cx: '16', cy: '12', r: '1' }],
  d('M7 3v2'), d('M12 2v3'), d('M17 3v2'),
])
export const IconoTextoVertical = icono('texto-vertical', [d('M4 8V4h11v4'), d('M9.5 4v16'), d('M7 20h5'), d('M19 8v12'), d('m16.5 17.5 2.5 2.5 2.5-2.5')])
export const IconoMascaraTexto = icono('mascara-texto', [punteado('M4 8V4h16v4'), punteado('M12 4v16'), punteado('M8 20h8')])
export const IconoMascaraTextoVertical = icono('mascara-texto-vertical', [punteado('M4 8V4h11v4'), punteado('M9.5 4v16'), punteado('M7 20h5'), d('M19 8v12'), d('m16.5 17.5 2.5 2.5 2.5-2.5')])
export const IconoDedo = icono('dedo', [
  d('M9 11V4.5a1.5 1.5 0 0 1 3 0V10'), d('M12 10V9a1.5 1.5 0 0 1 3 0v2'), d('M15 11v-.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1c-2 0-3-1-4-2.5L4.5 15a1.5 1.5 0 0 1 2.4-1.8L9 15v-4'),
])

const plumilla = [d('M12 3 6 13l3 6h6l3-6z'), d('M12 3v9'), ['circle', { cx: '12', cy: '13', r: '1.5' }] as Nodo]
export const IconoAnadirAncla = icono('anadir-ancla', [...plumilla, d('M19 3v6'), d('M16 6h6'), d('M9 21h6')])
export const IconoEliminarAncla = icono('eliminar-ancla', [...plumilla, d('M16 6h6'), d('M9 21h6')])
export const IconoConvertirAncla = icono('convertir-ancla', [d('M4 19 12 5l8 14'), ['rect', { x: '10', y: '3', width: '4', height: '4' }]])
