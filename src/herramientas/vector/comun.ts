// Lo que comparten la pluma, la selección de trazados y las formas: aciertos del
// puntero, el dibujo de los trazados sobre el lienzo y dónde va un trazado nuevo.
import { crearCapa, nombreLibre, motivoNoEditable } from '../../capas/operaciones.ts'
import { lienzoVacio, nuevoId } from '../../capas/operaciones.ts'
import {
  aplanar, clave, componentes, distancia, masCercano, type Ancla, type Operacion, type Trazado,
} from '../../trazado/modelo.ts'
import type { Figura } from '../../trazado/figuras.ts'
import type { Contorno, DatosForma, Relleno } from '../../trazado/tipos.ts'
import { conForma, destinoActual, leerDestino, type Destino } from '../../trazado/vectores.ts'
import { unirRect } from '../../nucleo/geometria.ts'
import type { Editor } from '../../nucleo/editor.ts'
import type { Capa, Documento, Punto, Rect, Vista } from '../../nucleo/tipos.ts'

export type ModoVector = 'forma' | 'trazado' | 'pixeles'
export type Combinar = 'nueva' | Operacion
export interface OpcionesVector {
  modo: ModoVector
  combinar: Combinar
  /** «primario» sigue al color frontal hasta que se elige otro relleno. */
  relleno: Relleno | { tipo: 'primario' }
  contorno: Contorno | null
}

export const rellenoElegido = (editor: Editor): Relleno => {
  const r = editor.vector.relleno
  return r.tipo === 'primario' ? { tipo: 'color', color: editor.primario } : r
}

/** Distancia en el documento a la que el puntero «toca» algo. */
export const tolerancia = (editor: Editor) => 6 / editor.vista.escala

export interface Acierto { sub: number; i: number }

export function anclaEn(t: Trazado, p: Punto, tol: number): Acierto | null {
  let mejor: Acierto | null = null, d = tol
  t.forEach((s, sub) => s.anclas.forEach((a, i) => {
    const di = distancia(a, p)
    if (di <= d) {
      d = di
      mejor = { sub, i }
    }
  }))
  return mejor
}

/** Las anclas cuyos tiradores se muestran: las elegidas y sus vecinas. */
export function conTiradores(t: Trazado, elegidas: ReadonlySet<string>): Set<string> {
  const salida = new Set<string>()
  t.forEach((s, sub) => s.anclas.forEach((_, i) => {
    if (!elegidas.has(clave(sub, i))) return
    const n = s.anclas.length
    for (const d of [-1, 0, 1]) {
      const j = s.cerrado ? (i + d + n) % n : i + d
      if (j >= 0 && j < n) salida.add(clave(sub, j))
    }
  }))
  return salida
}

export function tiradorEn(t: Trazado, p: Punto, tol: number, visibles: ReadonlySet<string>): (Acierto & { cual: 'ent' | 'sal' }) | null {
  let mejor: (Acierto & { cual: 'ent' | 'sal' }) | null = null, d = tol
  t.forEach((s, sub) => s.anclas.forEach((a, i) => {
    if (!visibles.has(clave(sub, i))) return
    for (const cual of ['ent', 'sal'] as const) {
      const q = a[cual]
      if (q && distancia(q, p) <= d) {
        d = distancia(q, p)
        mejor = { sub, i, cual }
      }
    }
  }))
  return mejor
}

export function segmentoEn(t: Trazado, p: Punto, tol: number) {
  const c = masCercano(t, p)
  return c && c.distancia <= tol ? c : null
}

/** Verdadero si el punto cae dentro del relleno de esos subtrazados (par-impar). */
export function dentroDe(t: Trazado, indices: readonly number[], p: Punto): boolean {
  let dentro = false
  for (const k of indices) {
    const q = aplanar(t[k], 0.5)
    for (let i = 0, j = q.length - 1; i < q.length; j = i++) {
      if (q[i].y > p.y !== q[j].y > p.y && p.x < ((q[j].x - q[i].x) * (p.y - q[i].y)) / (q[j].y - q[i].y) + q[i].x) dentro = !dentro
    }
  }
  return dentro
}

/** El componente bajo el punto: primero por su contorno y después por su interior. */
export function componenteEn(t: Trazado, p: Punto, tol: number): number[] | null {
  const grupos = componentes(t)
  const borde = segmentoEn(t, p, tol) ?? (() => {
    const a = anclaEn(t, p, tol)
    return a && { sub: a.sub }
  })()
  if (borde) return grupos.find((g) => g.includes(borde.sub))!
  for (let i = grupos.length - 1; i >= 0; i--) if (dentroDe(t, grupos[i], p)) return grupos[i]
  return null
}

export const clavesDe = (t: Trazado, subs: readonly number[]): string[] =>
  subs.flatMap((sub) => t[sub].anclas.map((_, i) => clave(sub, i)))

/** La capa de forma de más arriba bajo el punto. */
export function formaEn(doc: Documento, p: Punto, tol: number): Capa | null {
  for (let i = doc.capas.length - 1; i >= 0; i--) {
    const c = doc.capas[i]
    if (c.forma && !motivoNoEditable(c, doc.capas) && componenteEn(c.forma.trazado, p, tol)) return c
  }
  return null
}

// ---- Dibujo sobre el lienzo ----
interface Ayudas { anclas?: boolean; elegidas?: ReadonlySet<string> }

/** Línea fina y puntos de tamaño constante en pantalla. `v` es el marco de dibujo. */
export function dibujarTrazado(g: CanvasRenderingContext2D, t: Trazado, v: Vista, { anclas, elegidas = new Set() }: Ayudas = {}): void {
  const x = (p: Punto) => p.x * v.escala + v.x, y = (p: Punto) => p.y * v.escala + v.y
  g.save()
  g.lineWidth = 1
  g.beginPath()
  for (const s of t) {
    if (!s.anclas.length) continue
    g.moveTo(x(s.anclas[0]), y(s.anclas[0]))
    const n = s.cerrado ? s.anclas.length : s.anclas.length - 1
    for (let i = 0; i < n; i++) {
      const a: Ancla = s.anclas[i], b: Ancla = s.anclas[(i + 1) % s.anclas.length]
      const c1 = a.sal ?? a, c2 = b.ent ?? b
      g.bezierCurveTo(x(c1), y(c1), x(c2), y(c2), x(b), y(b))
    }
  }
  g.strokeStyle = '#3f8fff'
  g.stroke()
  if (anclas) {
    const visibles = conTiradores(t, elegidas)
    t.forEach((s, sub) => s.anclas.forEach((a, i) => {
      if (!visibles.has(clave(sub, i))) return
      for (const q of [a.ent, a.sal]) {
        if (!q) continue
        g.beginPath()
        g.moveTo(x(a), y(a))
        g.lineTo(x(q), y(q))
        g.stroke()
        g.beginPath()
        g.arc(x(q), y(q), 3, 0, Math.PI * 2)
        g.fillStyle = '#ffffff'
        g.fill()
        g.stroke()
      }
    }))
    t.forEach((s, sub) => s.anclas.forEach((a, i) => {
      g.fillStyle = elegidas.has(clave(sub, i)) ? '#3f8fff' : '#ffffff'
      g.fillRect(x(a) - 3, y(a) - 3, 6, 6)
      g.strokeRect(x(a) - 3, y(a) - 3, 6, 6)
    }))
  }
  g.restore()
}

/** Las anclas elegidas del trazado en uso (las de otro trazado no cuentan). */
export function anclasElegidas(editor: Editor, d: Destino | null = destinoActual(editor.visible)): ReadonlySet<string> {
  const s = editor.anclas
  return d && s.clave === (d.tipo === 'trazado' ? d.id : `${d.tipo}:${d.capaId}`) ? s.claves : new Set()
}

export function elegirAnclas(editor: Editor, d: Destino, claves: Iterable<string>): void {
  editor.anclas = { clave: d.tipo === 'trazado' ? d.id : `${d.tipo}:${d.capaId}`, claves: new Set(claves) }
  editor.repintarVista()
}

/** El trazado sobre el que actúan las herramientas, si se puede tocar. */
export function trazadoEditable(editor: Editor, doc = editor.documento): { destino: Destino; trazado: Trazado } | null {
  const destino = destinoActual(doc)
  const trazado = leerDestino(doc, destino)
  if (!destino || !trazado) return null
  if (destino.tipo !== 'trazado') {
    const capa = doc.capas.find((c) => c.id === destino.capaId)!
    if (motivoNoEditable(capa, doc.capas)) return null
  }
  return { destino, trazado }
}

const rectDeCapa = (c: Capa): Rect => ({ x: c.x, y: c.y, ancho: c.lienzo.width, alto: c.lienzo.height })

/** Vista previa recomponiendo solo lo que cambia: un trazado suelto no toca píxeles. */
export function previsualizarVector(editor: Editor, doc: Documento, d: Destino): void {
  if (d.tipo === 'trazado') return editor.previsualizar(doc, null)
  const antes = editor.visible.capas.find((c) => c.id === d.capaId)
  const despues = doc.capas.find((c) => c.id === d.capaId)
  if (!antes || !despues || d.tipo === 'mascara') return editor.previsualizar(doc)
  const r = unirRect(rectDeCapa(antes), rectDeCapa(despues))
  editor.previsualizar(doc, { x: r.x - 2, y: r.y - 2, ancho: r.ancho + 4, alto: r.alto + 4 })
}

/** El motivo por el que no cabe otro trazado aquí se avisa y se devuelve null. */
export interface Colocado { doc: Documento; destino: Destino; /** Índice del primer subtrazado añadido. */ sub: number }

/**
 * Coloca un trazado recién dibujado: en una capa de forma nueva o en la activa
 * (al combinar), o en el trazado elegido o «en uso».
 */
export function colocarTrazado(
  editor: Editor, doc: Documento, nuevo: Trazado, modo: 'forma' | 'trazado', nombre: string, figura?: Figura,
): Colocado | null {
  const combinar = editor.vector.combinar
  const conOp = nuevo.map((s, i) => (i === 0 ? { ...s, op: combinar === 'nueva' ? ('unir' as const) : combinar } : s))
  if (modo === 'forma') {
    const activa = doc.capas.find((c) => c.id === doc.activaId)
    if (combinar !== 'nueva' && activa?.forma) {
      const motivo = motivoNoEditable(activa, doc.capas)
      if (motivo) {
        editor.avisar(motivo)
        return null
      }
      const { figura: _, ...base } = activa.forma
      const forma: DatosForma = { ...base, trazado: [...base.trazado, ...conOp] }
      return {
        doc: { ...doc, trazadoActivo: null, capas: doc.capas.map((c) => (c === activa ? { ...c, ...conForma(forma) } : c)) },
        destino: { tipo: 'forma', capaId: activa.id }, sub: base.trazado.length,
      }
    }
    const forma: DatosForma = { trazado: conOp, relleno: rellenoElegido(editor), contorno: editor.vector.contorno, ...(figura && { figura }) }
    const capa = crearCapa({ nombre: nombreLibre(doc, nombre), lienzo: lienzoVacio() })
    const con = editor.insertar(doc, { ...capa, ...conForma(forma) })
    return { doc: { ...con, trazadoActivo: null }, destino: { tipo: 'forma', capaId: capa.id }, sub: 0 }
  }
  const lista = doc.trazados ?? []
  const elegido = lista.find((t) => t.id === doc.trazadoActivo)
  if (elegido) {
    return {
      doc: { ...doc, trazados: lista.map((t) => (t === elegido ? { ...t, trazado: [...t.trazado, ...conOp] } : t)) },
      destino: { tipo: 'trazado', id: elegido.id }, sub: elegido.trazado.length,
    }
  }
  const enUso = lista.find((t) => t.enUso)
  const id = enUso?.id ?? nuevoId()
  const trazado = { id, nombre: 'Trazado en uso', trazado: conOp, enUso: true }
  return {
    doc: { ...doc, trazados: enUso ? lista.map((t) => (t === enUso ? trazado : t)) : [...lista, trazado], trazadoActivo: id },
    destino: { tipo: 'trazado', id }, sub: 0,
  }
}
