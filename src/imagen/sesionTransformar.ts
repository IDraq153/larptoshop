// Sesión de transformación libre: separa lo que se transforma, monta la vista
// previa (sin crear lienzos) y remuestrea una sola vez al aplicar.
import { actualizarCapa, capaActiva, desplazamiento, moverContenido } from '../capas/operaciones.ts'
import { subarbol } from '../capas/arbol.ts'
import { copiaEditable } from '../capas/composicion.ts'
import { contexto, crearLienzo } from '../nucleo/lienzo.ts'
import { unirRect } from '../nucleo/geometria.ts'
import { dibujarTexto } from '../nucleo/texto.ts'
import { lienzoDeSeleccion } from '../seleccion/lienzo.ts'
import { limites } from '../seleccion/mascara.ts'
import { transformarMascara, mapearRect, type Matriz } from './geometria.ts'
import { lienzoDeCapa, transformarMascaraDeCapa, transformarVectorial } from './operaciones.ts'
import { conForma, mascaraVectorial, porMatriz, transformarForma } from '../trazado/vectores.ts'
import { transformar } from '../trazado/modelo.ts'
import { aplicarH } from './homografia.ts'
import { envolventeDe, envolventeH, inicial, transformacionDe, type Libre, type ModoTransformar } from './transformacion.ts'
import { deformarLienzo } from './deformarLienzo.ts'
import { rectDeMascara } from '../capas/mascara.ts'
import { crearSeleccion, type Seleccion } from '../seleccion/mascara.ts'
import type { Homografia } from './homografia.ts'
import type { Capa, Documento, Mascara, Rect } from '../nucleo/tipos.ts'

export interface SesionTransformacion {
  /** Rectángulo original de lo que se transforma, en el documento. */
  readonly rect: Rect
  valor: Libre
  modo?: ModoTransformar
  /** Solo se transforma el contorno de la selección. */
  readonly soloSeleccion?: boolean
  previa(v: Libre): { doc: Documento; zona: Rect }
  /** Documento definitivo; null si no cambia nada. Puede lanzar si queda demasiado grande. */
  aplicar(v: Libre): { doc: Documento; textoConvertido: boolean } | null
}

/** Rectángulo mínimo con píxeles no transparentes. */
export function limitesDeContenido(lienzo: HTMLCanvasElement): Rect | null {
  const { width, height } = lienzo
  // Se lee una copia para no degradar el rendimiento del lienzo original.
  const copia = crearLienzo(width, height)
  const g = contexto(copia, true)
  g.drawImage(lienzo, 0, 0)
  const datos = new Uint32Array(g.getImageData(0, 0, width, height).data.buffer)
  let x0 = width, y0 = height, x1 = -1, y1 = -1
  for (let y = 0; y < height; y++) {
    const fila = y * width
    for (let x = 0; x < width; x++) {
      // El alfa es el byte alto en las máquinas little-endian.
      if (!(datos[fila + x] >>> 24)) continue
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      y1 = y
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, ancho: x1 - x0 + 1, alto: y1 - y0 + 1 }
}

function recorte(fuente: HTMLCanvasElement, r: Rect): HTMLCanvasElement {
  const l = crearLienzo(r.ancho, r.alto)
  contexto(l).drawImage(fuente, -r.x, -r.y)
  return l
}

function dibujarTransformado(g: CanvasRenderingContext2D, pieza: HTMLCanvasElement, rect: Rect, m: Matriz, origen: Rect): void {
  const [a, b, c, d, e, f] = m
  g.save()
  g.imageSmoothingQuality = 'high'
  g.setTransform(a, b, c, d, e - origen.x, f - origen.y)
  g.drawImage(pieza, rect.x, rect.y)
  g.restore()
}

const margen = (r: Rect): Rect => ({ x: r.x - 2, y: r.y - 2, ancho: r.ancho + 4, alto: r.alto + 4 })

/** Píxeles que como mucho se calculan en cada fotograma de la vista previa. */
const PIXELES_PREVIA = 700_000
const escalaPrevia = (r: Rect) => Math.min(1, Math.sqrt(PIXELES_PREVIA / (r.ancho * r.alto)))

/** Pieza deformada para la vista previa, como «flotante» de una capa. */
function flotanteDeformado(pieza: HTMLCanvasElement, rect: Rect, h: Homografia, k: number) {
  const destino = envolventeH(h, rect)
  const lienzo = deformarLienzo(pieza, rect, h, destino, k)
  const matriz: Matriz = [1 / k, 0, 0, 1 / k, destino.x, destino.y]
  return { lienzo, x: 0, y: 0, matriz }
}

/** Forma y máscara vectorial deformadas como vector (homografía). */
function vectoresDeformados(c: Capa, h: Homografia): Partial<Capa> {
  const punto = (p: { x: number; y: number }) => aplicarH(h, p)
  const v = c.mascaraVectorial
  return {
    ...(c.forma && conForma(transformarForma(c.forma, punto))),
    ...(v && { mascaraVectorial: mascaraVectorial(transformar(v.trazado, punto), v.activa) }),
  }
}

/** En la vista previa, la máscara vectorial sigue la transformación afín sin redibujarse. */
const vectorialConMatriz = (c: Capa, matriz: Matriz): Partial<Capa> =>
  c.mascaraVectorial ? { mascaraVectorial: { ...c.mascaraVectorial, raster: { ...c.mascaraVectorial.raster, matriz } } } : {}

function mascaraPrevia(m: Mascara, h: Homografia, k: number): Mascara {
  const origen = rectDeMascara(m)
  const destino = envolventeH(h, origen)
  const escala = Math.min(k, escalaPrevia(destino))
  const lienzo = deformarLienzo(m.lienzo, origen, h, destino, escala, m.fondo)
  return { ...m, lienzo, x: 0, y: 0, matriz: [1 / escala, 0, 0, 1 / escala, destino.x, destino.y] }
}

/** La máscara de capa deformada a tamaño completo. */
function mascaraDeformada(m: Mascara, h: Homografia): Mascara {
  const origen = rectDeMascara(m)
  const destino = envolventeH(h, origen)
  lienzoDeCapa(destino)
  return { ...m, lienzo: deformarLienzo(m.lienzo, origen, h, destino, 1, m.fondo), x: destino.x, y: destino.y }
}

/** La selección transformada (con matriz afín o con homografía). */
function transformarContorno(s: Seleccion, doc: Documento, como: { afin: Matriz } | { h: Homografia }): Seleccion | null {
  if ('afin' in como) return transformarMascara(s, { matriz: como.afin, ancho: doc.ancho, alto: doc.alto }, true)
  const r = limites(s)
  const trozo = recorte(lienzoDeSeleccion(s), r)
  const destino = envolventeH(como.h, r)
  lienzoDeCapa(destino)
  const lienzo = crearLienzo(doc.ancho, doc.alto)
  const g = contexto(lienzo, true)
  g.drawImage(deformarLienzo(trozo, r, como.h, destino), destino.x, destino.y)
  const d = g.getImageData(0, 0, doc.ancho, doc.alto).data
  const datos = new Uint8Array(doc.ancho * doc.alto)
  for (let i = 0; i < datos.length; i++) datos[i] = d[i * 4 + 3]
  return crearSeleccion(doc.ancho, doc.alto, datos)
}

/** «Transformar selección»: mueve, escala o deforma el contorno sin tocar píxeles. */
export function crearSesionSeleccion(doc: Documento): SesionTransformacion | string {
  const s = doc.seleccion
  if (!s) return 'No hay ninguna selección que transformar.'
  const rect = limites(s)
  const igual = (v: Libre) => JSON.stringify(v) === JSON.stringify(inicial(rect))
  const resultado = (v: Libre) => {
    const como = transformacionDe(rect, v)
    return como && !igual(v) ? { ...doc, seleccion: transformarContorno(s, doc, como) } : doc
  }
  return {
    rect,
    soloSeleccion: true,
    valor: inicial(rect),
    previa: (v) => ({ zona: { x: 0, y: 0, ancho: 0, alto: 0 }, doc: resultado(v) }),
    aplicar: (v) => (igual(v) ? null : { doc: resultado(v), textoConvertido: false }),
  }
}

/** Todas las capas de un grupo se transforman a la vez, cada una desde su original. */
function sesionDeGrupo(doc: Documento, grupo: Capa): SesionTransformacion | string {
  const dentro = subarbol(doc.capas, grupo.id)
  const piezas = new Map<string, { pieza: HTMLCanvasElement; rect: Rect }>()
  for (const c of dentro) {
    if (c.tipo) continue
    const b = limitesDeContenido(c.lienzo)
    if (b) piezas.set(c.id, { pieza: recorte(c.lienzo, b), rect: { ...b, x: c.x + b.x, y: c.y + b.y } })
  }
  if (!piezas.size) return 'No hay nada que transformar: el grupo está vacío.'
  const rect = [...piezas.values()].map((p) => p.rect).reduce(unirRect)
  const ids = new Set(dentro.map((c) => c.id))
  const vacio = crearLienzo(1, 1)
  const cambiar = (fn: (c: Capa) => Capa): Documento => ({ ...doc, capas: doc.capas.map((c) => (ids.has(c.id) ? fn(c) : c)) })
  let anterior = rect

  return {
    rect,
    valor: inicial(rect),
    previa(v) {
      const como = transformacionDe(rect, v) ?? { afin: [1, 0, 0, 1, 0, 0] as Matriz }
      const ahora = envolventeDe(rect, v)
      const zona = margen(unirRect(anterior, ahora))
      anterior = ahora
      if ('h' in como) {
        const k = escalaPrevia(ahora)
        return {
          zona,
          doc: cambiar((c) => {
            const p = piezas.get(c.id)
            return {
              ...c,
              ...(p && { lienzo: vacio, x: p.rect.x, y: p.rect.y, texto: undefined, flotante: flotanteDeformado(p.pieza, p.rect, como.h, k) }),
              ...(c.mascara && { mascara: mascaraPrevia(c.mascara, como.h, k) }),
            }
          }),
        }
      }
      const matriz = como.afin
      return {
        zona,
        doc: cambiar((c) => {
          const p = piezas.get(c.id)
          return {
            ...c,
            ...(p && { lienzo: vacio, x: p.rect.x, y: p.rect.y, texto: undefined, flotante: { lienzo: p.pieza, x: p.rect.x, y: p.rect.y, matriz } }),
            ...(c.mascara && { mascara: { ...c.mascara, matriz } }),
            ...vectorialConMatriz(c, matriz),
          }
        }),
      }
    },
    aplicar(v) {
      const como = transformacionDe(rect, v)
      if (!como) throw new Error('La forma resultante no es válida.')
      if ('h' in como) {
        let textoConvertido = false
        const nuevo = cambiar((capa) => {
          const mascara = capa.mascara && mascaraDeformada(capa.mascara, como.h)
          const p = piezas.get(capa.id)
          if (!p) return mascara ? { ...capa, mascara } : capa
          if (capa.forma) return { ...capa, ...(mascara && { mascara }), ...vectoresDeformados(capa, como.h) }
          if (capa.texto) textoConvertido = true
          const destino = envolventeH(como.h, p.rect)
          lienzoDeCapa(destino)
          return { ...capa, lienzo: deformarLienzo(p.pieza, p.rect, como.h, destino), x: destino.x, y: destino.y, texto: undefined, ...(mascara && { mascara }), ...vectoresDeformados(capa, como.h) }
        })
        return { doc: nuevo, textoConvertido }
      }
      const matriz = como.afin
      const [a, b, c, d, e, f] = matriz
      if (a === 1 && b === 0 && c === 0 && d === 1 && Number.isInteger(e) && Number.isInteger(f)) {
        return e || f ? { doc: moverContenido(doc, [grupo.id], e, f), textoConvertido: false } : null
      }
      let textoConvertido = false
      const nuevo = cambiar((capa) => {
        const mascara = capa.mascara && transformarMascaraDeCapa(capa.mascara, matriz, true)
        const p = piezas.get(capa.id)
        if (!p) return mascara ? { ...capa, mascara } : capa
        if (capa.forma) return { ...capa, ...conForma(transformarForma(capa.forma, porMatriz(matriz), matriz)), ...(mascara && { mascara }), ...transformarVectorial(capa, matriz) }
        if (capa.texto) textoConvertido = true
        const destino = mapearRect(matriz, p.rect)
        const lienzo = lienzoDeCapa(destino)
        dibujarTransformado(contexto(lienzo), p.pieza, p.rect, matriz, destino)
        return { ...capa, lienzo, x: destino.x, y: destino.y, texto: undefined, ...(mascara && { mascara }), ...transformarVectorial(capa, matriz) }
      })
      return { doc: nuevo, textoConvertido }
    },
  }
}

/** Devuelve la sesión o el motivo por el que no se puede empezar. */
export function crearSesionTransformacion(doc: Documento, enMascara: boolean): SesionTransformacion | string {
  const capa = capaActiva(doc)
  const seleccion = doc.seleccion
  if (capa.tipo === 'ajuste') return 'Las capas de ajuste no tienen píxeles que transformar.'
  if (capa.tipo === 'grupo') {
    return seleccion ? 'Para transformar un grupo, quita antes la selección.' : sesionDeGrupo(doc, capa)
  }
  if (seleccion && enMascara) return 'Para transformar lo seleccionado, elige la miniatura de la capa.'

  let pieza: HTMLCanvasElement
  let rect: Rect
  /** Lo que queda quieto: la capa con el hueco, o nada. */
  let base: { lienzo: HTMLCanvasElement; x: number; y: number }
  if (seleccion) {
    const editable = copiaEditable(capa, doc)
    if (!editable) return 'La capa está demasiado lejos del lienzo para transformar la selección.'
    const s = limites(seleccion)
    const mascara = lienzoDeSeleccion(seleccion)
    const trozo = crearLienzo(s.ancho, s.alto)
    const gt = contexto(trozo)
    gt.drawImage(editable.lienzo, editable.x - s.x, editable.y - s.y)
    gt.globalCompositeOperation = 'destination-in'
    gt.drawImage(mascara, -s.x, -s.y)
    const c = limitesDeContenido(trozo)
    if (!c) return 'No hay nada que transformar: lo seleccionado está vacío en esta capa.'
    pieza = recorte(trozo, c)
    rect = { ...c, x: s.x + c.x, y: s.y + c.y }
    const g = contexto(editable.lienzo)
    g.globalCompositeOperation = 'destination-out'
    g.drawImage(mascara, -editable.x, -editable.y)
    base = editable
  } else {
    const c = limitesDeContenido(capa.lienzo)
    if (!c) return 'No hay nada que transformar: la capa está vacía.'
    pieza = recorte(capa.lienzo, c)
    rect = { ...c, x: capa.x + c.x, y: capa.y + c.y }
    base = { lienzo: crearLienzo(1, 1), x: rect.x, y: rect.y }
  }

  let anterior = rect

  return {
    rect,
    valor: inicial(rect),
    previa(v) {
      const como = transformacionDe(rect, v) ?? { afin: [1, 0, 0, 1, 0, 0] as Matriz }
      const ahora = envolventeDe(rect, v)
      const zona = margen(unirRect(anterior, ahora))
      anterior = ahora
      if ('h' in como) {
        const k = escalaPrevia(ahora)
        const mascara = !seleccion && capa.mascara ? mascaraPrevia(capa.mascara, como.h, k) : capa.mascara
        return {
          zona,
          doc: {
            ...actualizarCapa(doc, capa.id, { ...base, texto: undefined, flotante: flotanteDeformado(pieza, rect, como.h, k), mascara }),
            seleccion: null,
          },
        }
      }
      const matriz = como.afin
      const mascara = !seleccion && capa.mascara ? { ...capa.mascara, matriz } : capa.mascara
      return {
        zona,
        doc: {
          ...actualizarCapa(doc, capa.id, {
            ...base, texto: undefined, flotante: { lienzo: pieza, x: rect.x, y: rect.y, matriz }, mascara, ...(!seleccion && vectorialConMatriz(capa, matriz)),
          }),
          seleccion: null,
        },
      }
    },
    aplicar(v) {
      const como = transformacionDe(rect, v)
      if (!como) throw new Error('La forma resultante no es válida.')
      if ('h' in como) {
        const destino = envolventeH(como.h, rect)
        const zona = seleccion
          ? unirRect({ x: base.x, y: base.y, ancho: base.lienzo.width, alto: base.lienzo.height }, destino)
          : destino
        const lienzo = lienzoDeCapa(zona)
        const g = contexto(lienzo)
        if (seleccion) g.drawImage(base.lienzo, base.x - zona.x, base.y - zona.y)
        g.drawImage(deformarLienzo(pieza, rect, como.h, destino), destino.x - zona.x, destino.y - zona.y)
        const mascara = !seleccion && capa.mascara ? mascaraDeformada(capa.mascara, como.h) : capa.mascara
        return {
          doc: {
            ...actualizarCapa(doc, capa.id, { lienzo, x: zona.x, y: zona.y, texto: undefined, mascara, ...(!seleccion && vectoresDeformados(capa, como.h)) }),
            seleccion: seleccion && transformarContorno(seleccion, doc, como),
          },
          textoConvertido: !!capa.texto,
        }
      }
      const matriz = como.afin
      const [a, b, c, d, e, f] = matriz
      const lineal = a === 1 && b === 0 && c === 0 && d === 1
      const traslacion = lineal && Number.isInteger(e) && Number.isInteger(f)
      if (traslacion && !e && !f) return null
      const nuevaSeleccion = seleccion
        ? transformarMascara(seleccion, { matriz, ancho: doc.ancho, alto: doc.alto }, !traslacion)
        : seleccion
      // Mover sin más: exacto, sin tocar píxeles (conserva el texto).
      if (traslacion && !seleccion) {
        return { doc: actualizarCapa(doc, capa.id, desplazamiento(capa, e, f)), textoConvertido: false }
      }
      const mascara = !seleccion && capa.mascara ? transformarMascaraDeCapa(capa.mascara, matriz, true) : capa.mascara
      const vector = seleccion ? {} : transformarVectorial(capa, matriz)
      // Una forma se transforma como vector: no se remuestrea.
      if (capa.forma && !seleccion) {
        const forma = conForma(transformarForma(capa.forma, porMatriz(matriz), matriz))
        return { doc: actualizarCapa(doc, capa.id, { ...forma, mascara, ...vector }), textoConvertido: false }
      }

      // Un texto escalado por igual se vuelve a dibujar y sigue editable.
      const t = capa.texto
      if (t && !seleccion && !v.esquinas && v.angulo === 0 && v.ex > 0 && Math.abs(v.ex - v.ey) < 0.001) {
        const tamano = Math.round(t.tamano * v.ex)
        if (tamano >= 8 && tamano <= 400) {
          const texto = {
            ...t, tamano,
            ...(t.interlineado && { interlineado: Math.round(t.interlineado * v.ex) }),
            ...(t.caja && { caja: { ancho: Math.round(t.caja.ancho * v.ex), alto: Math.round(t.caja.alto * v.ex) } }),
          }
          const lienzo = dibujarTexto(texto)
          const mx = capa.x + capa.lienzo.width / 2, my = capa.y + capa.lienzo.height / 2
          const x = Math.round(a * mx + c * my + e - lienzo.width / 2)
          const y = Math.round(b * mx + d * my + f - lienzo.height / 2)
          return { doc: actualizarCapa(doc, capa.id, { lienzo, x, y, texto, mascara, ...vector }), textoConvertido: false }
        }
      }

      const destino = mapearRect(matriz, rect)
      const zona = seleccion
        ? unirRect({ x: base.x, y: base.y, ancho: base.lienzo.width, alto: base.lienzo.height }, destino)
        : destino
      const lienzo = lienzoDeCapa(zona)
      const g = contexto(lienzo)
      if (seleccion) g.drawImage(base.lienzo, base.x - zona.x, base.y - zona.y)
      dibujarTransformado(g, pieza, rect, matriz, zona)
      return {
        doc: {
          ...actualizarCapa(doc, capa.id, { lienzo, x: zona.x, y: zona.y, texto: undefined, mascara, ...vector }),
          seleccion: nuevaSeleccion,
        },
        textoConvertido: !!t,
      }
    },
  }
}

