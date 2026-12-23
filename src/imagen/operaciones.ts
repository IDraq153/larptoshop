// Operaciones de imagen y de capa. Devuelven un documento nuevo o lanzan un error.
import { actualizarCapa, capaActiva, desplazamiento } from '../capas/operaciones.ts'
import { contexto, crearLienzo, errorDeMedidas, PIXELES_MAXIMOS } from '../nucleo/lienzo.ts'
import {
  escalarMascara, escalarRect, giroDeCapa, mapearRect, opDeAngulo, recortarMascara,
  rotacionLibre, transformacionExacta, transformarMascara, type OpExacta, type Transformacion,
} from './geometria.ts'
import { rectDeMascara } from '../capas/mascara.ts'
import { subarbol } from '../capas/arbol.ts'
import { conForma, mascaraVectorial, porMatriz, transformarForma, transformarGuardados } from '../trazado/vectores.ts'
import { escalarEstilos } from '../capas/estilos.ts'
import { unirRect } from '../nucleo/geometria.ts'
import type { Capa, Documento, Guia, Mascara, Rect, SeleccionGuardada } from '../nucleo/tipos.ts'
import type { Seleccion } from '../seleccion/mascara.ts'

/** «Eliminar píxeles recortados»: las capas y máscaras pierden lo que queda fuera del lienzo. */
export function eliminarFuera(doc: Documento): Documento {
  const dentro = (r: Rect): Rect | null => {
    const x = Math.max(0, r.x), y = Math.max(0, r.y)
    const ancho = Math.min(doc.ancho, r.x + r.ancho) - x, alto = Math.min(doc.alto, r.y + r.alto) - y
    return ancho > 0 && alto > 0 ? { x, y, ancho, alto } : null
  }
  const recortado = (l: HTMLCanvasElement, x: number, y: number) => {
    const r = dentro({ x, y, ancho: l.width, alto: l.height })
    if (r && r.x === x && r.y === y && r.ancho === l.width && r.alto === l.height) return null
    const lienzo = crearLienzo(r?.ancho ?? 1, r?.alto ?? 1)
    if (r) contexto(lienzo).drawImage(l, x - r.x, y - r.y)
    return { lienzo, x: r?.x ?? 0, y: r?.y ?? 0 }
  }
  return {
    ...doc,
    capas: doc.capas.map((c): Capa => {
      // Las formas son vectoriales: lo que sobresale no se pierde.
      const pixeles = c.tipo || c.forma ? null : recortado(c.lienzo, c.x, c.y)
      const m = c.mascara && recortado(c.mascara.lienzo, c.mascara.x, c.mascara.y)
      return { ...c, ...(pixeles && { ...pixeles, texto: undefined }), ...(m && { mascara: { ...c.mascara!, ...m } }) }
    }),
  }
}

/** Las selecciones guardadas sufren la misma operación que la activa. */
function conGuardadas(doc: Documento, fn: (s: Seleccion) => Seleccion | null): readonly SeleccionGuardada[] | undefined {
  return doc.selecciones?.flatMap((g) => {
    const seleccion = fn(g.seleccion)
    return seleccion ? [{ nombre: g.nombre, seleccion }] : []
  })
}

/** Las guías siguen la imagen mientras la matriz no las incline. */
function guiasTransformadas(guias: readonly Guia[] | undefined, [a, b, c, d, e, f]: Transformacion['matriz']): Guia[] | undefined {
  const recta = (Math.abs(b) < 1e-9 && Math.abs(c) < 1e-9) || (Math.abs(a) < 1e-9 && Math.abs(d) < 1e-9)
  if (!guias) return undefined
  if (!recta) return []
  const gira = Math.abs(a) < 1e-9
  return guias.map((g): Guia => {
    if (g.eje === 'v') return gira ? { eje: 'h', posicion: Math.round(b * g.posicion + f) } : { eje: 'v', posicion: Math.round(a * g.posicion + e) }
    return gira ? { eje: 'v', posicion: Math.round(c * g.posicion + e) } : { eje: 'h', posicion: Math.round(d * g.posicion + f) }
  })
}

/** Máximo por lado que admiten los lienzos de los navegadores. */
const LADO_CAPA = 16384

export const rectDeCapa = (c: Capa): Rect => ({ x: c.x, y: c.y, ancho: c.lienzo.width, alto: c.lienzo.height })

export function lienzoDeCapa(r: Rect): HTMLCanvasElement {
  if (r.ancho > LADO_CAPA || r.alto > LADO_CAPA || r.ancho * r.alto > PIXELES_MAXIMOS * 2) {
    throw new Error('Una de las capas quedaría demasiado grande. Recorta o reduce la imagen primero.')
  }
  return crearLienzo(r.ancho, r.alto)
}

/** Recortar solo desplaza las capas: lo que queda fuera se conserva y el texto sigue editable. */
export function recortarDocumento(doc: Documento, r: Rect): Documento {
  return {
    ...doc,
    ancho: r.ancho,
    alto: r.alto,
    capas: doc.capas.map((c) => ({ ...c, ...desplazamiento(c, -r.x, -r.y) })),
    seleccion: doc.seleccion ? recortarMascara(doc.seleccion, r) : null,
    ...(doc.selecciones && { selecciones: conGuardadas(doc, (s) => recortarMascara(s, r)) }),
    ...(doc.guias && { guias: guiasTransformadas(doc.guias, [1, 0, 0, 1, -r.x, -r.y]) }),
    ...(doc.trazados && { trazados: transformarGuardados(doc.trazados, porMatriz([1, 0, 0, 1, -r.x, -r.y])) }),
  }
}

export function redimensionarDocumento(doc: Documento, ancho: number, alto: number, suave: boolean): Documento {
  const error = errorDeMedidas(ancho, alto)
  if (error) throw new Error(error)
  const sx = ancho / doc.ancho, sy = alto / doc.alto
  const matriz = [sx, 0, 0, sy, 0, 0] as const
  const capas = doc.capas.map((c): Capa => {
    let pixeles: Partial<Capa> = {}
    // Los grupos y los ajustes no tienen píxeles: solo su máscara.
    if (!c.tipo) {
      const r = escalarRect(rectDeCapa(c), sx, sy)
      const lienzo = lienzoDeCapa(r)
      const g = contexto(lienzo)
      g.imageSmoothingEnabled = suave
      g.imageSmoothingQuality = 'high'
      g.drawImage(c.lienzo, 0, 0, r.ancho, r.alto)
      const estilos = c.estilos && escalarEstilos(c.estilos, Math.sqrt(sx * sy))
      pixeles = { lienzo, x: r.x, y: r.y, texto: undefined, ...(estilos && { estilos }) }
    }
    let mascara = c.mascara
    if (mascara) {
      const rm = escalarRect(rectDeMascara(mascara), sx, sy)
      const lm = lienzoDeCapa(rm)
      const gm = contexto(lm)
      gm.imageSmoothingEnabled = suave
      gm.imageSmoothingQuality = 'high'
      gm.drawImage(mascara.lienzo, 0, 0, rm.ancho, rm.alto)
      mascara = { ...mascara, lienzo: lm, x: rm.x, y: rm.y }
    }
    // Las formas se escalan como vector, con su contorno.
    if (c.forma) {
      const k = Math.sqrt(sx * sy)
      const forma = transformarForma(c.forma, porMatriz(matriz), matriz)
      const contorno = forma.contorno && { ...forma.contorno, grosor: Math.max(0.5, Math.round(forma.contorno.grosor * k * 10) / 10) }
      pixeles = { ...pixeles, ...conForma({ ...forma, contorno }) }
    }
    const v = c.mascaraVectorial
    return {
      ...c, ...pixeles, ...(mascara && { mascara }),
      ...(v && { mascaraVectorial: mascaraVectorial(transformarForma({ trazado: v.trazado, relleno: { tipo: 'ninguno' }, contorno: null }, porMatriz(matriz)).trazado, v.activa) }),
    }
  })
  return {
    ...doc, ancho, alto, capas,
    seleccion: doc.seleccion ? escalarMascara(doc.seleccion, ancho, alto, suave) : null,
    ...(doc.selecciones && { selecciones: conGuardadas(doc, (s) => escalarMascara(s, ancho, alto, suave)) }),
    ...(doc.guias && { guias: guiasTransformadas(doc.guias, matriz) }),
    ...(doc.trazados && { trazados: transformarGuardados(doc.trazados, porMatriz(matriz)) }),
  }
}

function transformarPixeles(c: Capa, t: Transformacion, destino: Rect, suave: boolean): HTMLCanvasElement {
  const lienzo = lienzoDeCapa(destino)
  const g = contexto(lienzo)
  g.imageSmoothingEnabled = suave
  g.imageSmoothingQuality = 'high'
  const [a, b, cc, d, e, f] = t.matriz
  g.setTransform(a, b, cc, d, e - destino.x, f - destino.y)
  g.drawImage(c.lienzo, c.x, c.y)
  return lienzo
}

/** La misma transformación que sus píxeles; lo que queda fuera sigue valiendo `fondo`. */
export function transformarMascaraDeCapa(m: Mascara, matriz: Transformacion['matriz'], suave: boolean): Mascara {
  const r = mapearRect(matriz, rectDeMascara(m))
  const lienzo = lienzoDeCapa(r)
  const g = contexto(lienzo)
  if (m.fondo) {
    g.fillStyle = '#ffffff'
    g.fillRect(0, 0, r.ancho, r.alto)
  }
  g.imageSmoothingEnabled = suave
  g.imageSmoothingQuality = 'high'
  const [a, b, c, d, e, f] = matriz
  g.setTransform(a, b, c, d, e - r.x, f - r.y)
  g.clearRect(m.x, m.y, m.lienzo.width, m.lienzo.height)
  // Sumar sobre el hueco evita costuras en los bordes suavizados.
  g.globalCompositeOperation = 'lighter'
  g.drawImage(m.lienzo, m.x, m.y)
  return { ...m, lienzo, x: r.x, y: r.y }
}

export function aplicarADocumento(doc: Documento, t: Transformacion, suave: boolean): Documento {
  const error = errorDeMedidas(t.ancho, t.alto)
  if (error) throw new Error(error)
  return {
    ...doc,
    ancho: t.ancho,
    alto: t.alto,
    capas: doc.capas.map((c) => transformarCapa(c, t, suave)),
    seleccion: doc.seleccion ? transformarMascara(doc.seleccion, t, suave) : null,
    ...(doc.selecciones && { selecciones: conGuardadas(doc, (s) => transformarMascara(s, t, suave)) }),
    ...(doc.guias && { guias: guiasTransformadas(doc.guias, t.matriz) }),
    ...(doc.trazados && { trazados: transformarGuardados(doc.trazados, porMatriz(t.matriz)) }),
  }
}

function transformarCapa(c: Capa, t: Transformacion, suave: boolean): Capa {
  const mascara = c.mascara && transformarMascaraDeCapa(c.mascara, t.matriz, suave)
  if (c.tipo) return mascara ? { ...c, mascara } : c
  const vector = transformarVectorial(c, t.matriz)
  if (c.forma) return { ...c, ...conForma(transformarForma(c.forma, porMatriz(t.matriz), t.matriz)), ...(mascara && { mascara }), ...vector }
  const r = mapearRect(t.matriz, rectDeCapa(c))
  return { ...c, lienzo: transformarPixeles(c, t, r, suave), x: r.x, y: r.y, texto: undefined, ...(mascara && { mascara }), ...vector }
}

/** La máscara vectorial transformada como vector. */
export function transformarVectorial(c: Capa, matriz: Transformacion['matriz']): Partial<Capa> {
  const v = c.mascaraVectorial
  if (!v) return {}
  const f = porMatriz(matriz)
  return { mascaraVectorial: mascaraVectorial(transformarForma({ trazado: v.trazado, relleno: { tipo: 'ninguno' }, contorno: null }, f).trazado, v.activa) }
}

export function transformarDocumento(doc: Documento, op: OpExacta): Documento {
  return aplicarADocumento(doc, transformacionExacta(op, doc.ancho, doc.alto), false)
}

export function rotarDocumento(doc: Documento, grados: number): Documento {
  const op = opDeAngulo(grados)
  if (op === 'nada') return doc
  if (op) return transformarDocumento(doc, op)
  return aplicarADocumento(doc, rotacionLibre(grados, doc.ancho, doc.alto), true)
}

/** Rota o voltea solo la capa activa sobre su propio centro. */
export function transformarCapaActiva(doc: Documento, op: OpExacta): Documento {
  const c = capaActiva(doc)
  if (c.tipo) return transformarConjunto(doc, c, op)
  const w = c.lienzo.width, h = c.lienzo.height
  const t = transformacionExacta(op, w, h)
  const gira = op === 'derecha' || op === 'izquierda'
  const r = gira ? giroDeCapa(rectDeCapa(c)) : rectDeCapa(c)
  const lienzo = lienzoDeCapa(r)
  const g = contexto(lienzo)
  g.imageSmoothingEnabled = false
  g.setTransform(...t.matriz)
  g.drawImage(c.lienzo, 0, 0)
  // La máscara gira con la capa: mismo giro, referido al origen de la capa en el documento.
  const [a, b, cc, d, e, f] = t.matriz
  // La misma transformación, referida al origen de la capa en el documento.
  const enDocumento = [a, b, cc, d, r.x + e - a * c.x - cc * c.y, r.y + f - b * c.x - d * c.y] as const
  const mascara = c.mascara && transformarMascaraDeCapa(c.mascara, enDocumento, false)
  const pixeles = c.forma ? conForma(transformarForma(c.forma, porMatriz(enDocumento), enDocumento)) : { lienzo, x: r.x, y: r.y }
  return actualizarCapa(doc, c.id, { ...pixeles, texto: undefined, ...(mascara && { mascara }), ...transformarVectorial(c, enDocumento) })
}

/** Gira o voltea un grupo (o la máscara de un ajuste) como un bloque, sobre su centro. */
function transformarConjunto(doc: Documento, raiz: Capa, op: OpExacta): Documento {
  const dentro = subarbol(doc.capas, raiz.id)
  const rects = dentro.filter((c) => !c.tipo).map(rectDeCapa)
  const r = rects.length ? rects.reduce(unirRect) : { x: 0, y: 0, ancho: doc.ancho, alto: doc.alto }
  const t = transformacionExacta(op, r.ancho, r.alto)
  const nuevo = op === 'derecha' || op === 'izquierda' ? giroDeCapa(r) : r
  const [a, b, c, d, e, f] = t.matriz
  const global: Transformacion = {
    ...t, matriz: [a, b, c, d, nuevo.x + e - a * r.x - c * r.y, nuevo.y + f - b * r.x - d * r.y],
  }
  const ids = new Set(dentro.map((x) => x.id))
  return { ...doc, capas: doc.capas.map((x) => (ids.has(x.id) ? transformarCapa(x, global, false) : x)) }
}
