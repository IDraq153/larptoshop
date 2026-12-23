// Recorte girado y recorte con perspectiva sobre un documento entero.
import { contexto, crearLienzo, errorDeMedidas } from '../nucleo/lienzo.ts'
import { deformarLienzo } from './deformarLienzo.ts'
import { aplicarH, homografia, type Cuad, type Homografia } from './homografia.ts'
import { matrizDeRecorte, medidasDeCuad } from './recorte.ts'
import { rectDeMascara } from '../capas/mascara.ts'
import { aplicarADocumento, rectDeCapa } from './operaciones.ts'
import { cuadDeRect } from './transformacion.ts'
import { crearSeleccion, type Seleccion } from '../seleccion/mascara.ts'
import { lienzoDeSeleccion } from '../seleccion/lienzo.ts'
import { conForma, mascaraVectorial, transformarForma, transformarGuardados } from '../trazado/vectores.ts'
import { transformar, type FnPunto } from '../trazado/modelo.ts'
import type { Capa, Documento, Mascara, Rect } from '../nucleo/tipos.ts'

export function recortarGirado(doc: Documento, marco: Rect, angulo: number): Documento {
  return aplicarADocumento(doc, { matriz: matrizDeRecorte(marco, angulo), ancho: marco.ancho, alto: marco.alto }, true)
}

/** La parte de `origen` que cae dentro del resultado, deformada; null si no cae nada. */
function parte(lienzo: HTMLCanvasElement, origen: Rect, h: Homografia, ancho: number, alto: number, fondo = 0) {
  const q = cuadDeRect(origen).map((p) => aplicarH(h, p))
  // Puntos al otro lado del horizonte: no se puede acotar, se calcula todo.
  const sano = cuadDeRect(origen).every((p) => (h[6] * p.x + h[7] * p.y + h[8]) > 0)
  const x0 = sano ? Math.max(0, Math.floor(Math.min(...q.map((p) => p.x)))) : 0
  const y0 = sano ? Math.max(0, Math.floor(Math.min(...q.map((p) => p.y)))) : 0
  const x1 = sano ? Math.min(ancho, Math.ceil(Math.max(...q.map((p) => p.x)))) : ancho
  const y1 = sano ? Math.min(alto, Math.ceil(Math.max(...q.map((p) => p.y)))) : alto
  if (x1 <= x0 || y1 <= y0) return null
  const destino = { x: x0, y: y0, ancho: x1 - x0, alto: y1 - y0 }
  return { lienzo: deformarLienzo(lienzo, origen, h, destino, 1, fondo), x: x0, y: y0 }
}

/** Endereza el cuadrilátero a un rectángulo; el resultado es el documento nuevo. */
export function recortarPerspectiva(doc: Documento, cuad: Cuad): Documento {
  const { ancho, alto } = medidasDeCuad(cuad)
  const error = errorDeMedidas(ancho, alto)
  if (error) throw new Error(error)
  const h = homografia(cuad, cuadDeRect({ x: 0, y: 0, ancho, alto }))
  if (!h) throw new Error('Las cuatro esquinas no forman un cuadrilátero válido.')

  const mascaraDe = (m: Mascara): Mascara => {
    const p = parte(m.lienzo, rectDeMascara(m), h, ancho, alto, m.fondo)
    return { ...m, ...(p ?? { lienzo: crearLienzo(1, 1), x: 0, y: 0 }) }
  }
  const seleccionDe = (s: Seleccion): Seleccion | null => {
    const l = crearLienzo(ancho, alto)
    const g = contexto(l, true)
    const p = parte(lienzoDeSeleccion(s), { x: 0, y: 0, ancho: s.ancho, alto: s.alto }, h, ancho, alto)
    if (p) g.drawImage(p.lienzo, p.x, p.y)
    const d = g.getImageData(0, 0, ancho, alto).data
    const datos = new Uint8Array(ancho * alto)
    for (let i = 0; i < datos.length; i++) datos[i] = d[i * 4 + 3]
    return crearSeleccion(ancho, alto, datos)
  }
  // Los vectores se deforman punto a punto (anclas y tiradores).
  const punto: FnPunto = (p) => aplicarH(h, p)
  const capas = doc.capas.map((c): Capa => {
    const v = c.mascaraVectorial
    const vector = v && { mascaraVectorial: mascaraVectorial(transformar(v.trazado, punto), v.activa) }
    const mascara = c.mascara && mascaraDe(c.mascara)
    if (c.tipo) return mascara ? { ...c, mascara } : c
    if (c.forma) return { ...c, ...conForma(transformarForma(c.forma, punto)), ...(mascara && { mascara }), ...vector }
    const p = parte(c.lienzo, rectDeCapa(c), h, ancho, alto)
    return { ...c, ...(p ?? { lienzo: crearLienzo(1, 1), x: 0, y: 0 }), texto: undefined, ...(mascara && { mascara }), ...vector }
  })
  return {
    ...doc, ancho, alto, capas,
    seleccion: doc.seleccion ? seleccionDe(doc.seleccion) : null,
    selecciones: doc.selecciones?.flatMap((g) => {
      const s = seleccionDe(g.seleccion)
      return s ? [{ ...g, seleccion: s }] : []
    }),
    ...(doc.trazados && { trazados: transformarGuardados(doc.trazados, punto) }),
    // Las guías dejan de tener sentido en la imagen enderezada.
    guias: [],
  }
}
