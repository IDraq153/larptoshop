// Selección de trazado (mueve componentes enteros) y Selección directa (anclas,
// tiradores y segmentos).
import { MousePointer, MousePointer2 } from 'lucide-react'
import {
  arrastrarSegmento, borrarAnclas, clave, desplazar, moverAnclas, moverTirador, type Trazado,
} from '../../trazado/modelo.ts'
import { conDestinoVectorial, desplazarForma, conForma, type Destino } from '../../trazado/vectores.ts'
import { borrarCapa, desplazamiento } from '../../capas/operaciones.ts'
import { limitarAngulo } from '../../seleccion/poligono.ts'
import { ajustarPunto } from '../imanes.ts'
import {
  anclaEn, anclasElegidas, clavesDe, componenteEn, conTiradores, elegirAnclas, formaEn, previsualizarVector,
  segmentoEn, tiradorEn, tolerancia, trazadoEditable,
} from './comun.ts'
import { radioEn, arrastrarRadio } from './radios.ts'
import type { Editor } from '../../nucleo/editor.ts'
import type { Documento, Punto, Rect } from '../../nucleo/tipos.ts'
import type { EventoPuntero, Herramienta } from '../tipos.ts'

type Arrastre =
  | { tipo: 'anclas'; inicio: Punto; origen: Punto; duplicar: boolean }
  | { tipo: 'tirador'; sub: number; i: number; cual: 'ent' | 'sal' }
  | { tipo: 'segmento'; inicio: Punto; sub: number; seg: number; t: number }
  | { tipo: 'marco'; inicio: Punto; fin: Punto; previas: ReadonlySet<string> }

interface Estado { doc: Documento; destino: Destino | null; trazado: Trazado; arrastre: Arrastre; cambiado: boolean }

/** Desplaza las anclas elegidas; si son todas las de una forma, se mueve entera y sigue «viva». */
export function desplazarElegidas(doc: Documento, destino: Destino, trazado: Trazado, claves: ReadonlySet<string>, dx: number, dy: number): Documento {
  const todas = claves.size === trazado.reduce((n, s) => n + s.anclas.length, 0)
  if (todas && destino.tipo === 'forma') {
    const capa = doc.capas.find((c) => c.id === destino.capaId)!
    const forma = desplazarForma(capa.forma!, dx, dy)
    // Con un motivo el dibujo depende de la posición; si no, basta mover los píxeles.
    const cambios = forma.relleno.tipo === 'motivo' ? conForma(forma) : { x: capa.x + dx, y: capa.y + dy, forma }
    return { ...doc, capas: doc.capas.map((c) => (c === capa ? { ...c, ...cambios } : c)) }
  }
  if (todas && destino.tipo === 'mascara') {
    const capa = doc.capas.find((c) => c.id === destino.capaId)!
    const { mascaraVectorial } = desplazamiento({ ...capa, forma: undefined, mascara: undefined }, dx, dy)
    return { ...doc, capas: doc.capas.map((c) => (c === capa ? { ...c, mascaraVectorial } : c)) }
  }
  return conDestinoVectorial(doc, destino, todas ? desplazar(trazado, dx, dy) : moverAnclas(trazado, claves, dx, dy))
}

/** Supr: quita lo elegido. Una forma que se queda vacía se borra como capa. */
export function borrarElegidas(editor: Editor): boolean {
  const e = trazadoEditable(editor)
  if (!e) return false
  const claves = anclasElegidas(editor, e.destino)
  if (!claves.size) return false
  const trazado = borrarAnclas(e.trazado, claves)
  const doc = editor.documento
  elegirAnclas(editor, e.destino, [])
  if (!trazado.length && e.destino.tipo === 'forma' && doc.capas.length > 1) {
    editor.confirmar('Borrar forma', borrarCapa(doc, e.destino.capaId))
  } else editor.confirmar('Borrar puntos de ancla', conDestinoVectorial(doc, e.destino, trazado))
  return true
}

const rectEntre = (a: Punto, b: Punto): Rect => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), ancho: Math.abs(a.x - b.x), alto: Math.abs(a.y - b.y) })
const contiene = (r: Rect, p: Punto) => p.x >= r.x && p.y >= r.y && p.x <= r.x + r.ancho && p.y <= r.y + r.alto

export function crearSeleccionDeTrazado(directa: boolean): Herramienta {
  let estado: Estado | null = null
  const FLECHAS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

  const herramienta: Herramienta = {
    id: directa ? 'seleccion-directa' : 'seleccion-trazado',
    nombre: directa ? 'Selección directa' : 'Selección de trazado',
    tecla: 'A',
    icono: directa ? MousePointer : MousePointer2,
    cursor: 'default',
    ayuda: directa
      ? 'Arrastra puntos, tiradores o segmentos. Mayús añade a la selección; arrastra en vacío para un marco. Flechas y Supr.'
      : 'Arrastra un trazado para moverlo entero; Alt lo duplica. Mayús añade; Supr lo borra.',
    opciones: [],
    alBajar(editor, ev) {
      estado = null
      if (ev.boton !== 0) return
      // Controles de radio de un rectángulo vivo.
      const radio = radioEn(editor, ev)
      if (radio) return arrastrarRadio.empezar(editor, radio)
      const tol = tolerancia(editor)
      let actual = trazadoEditable(editor)
      let doc = editor.documento
      const previas = actual ? anclasElegidas(editor, actual.destino) : new Set<string>()

      if (directa && actual) {
        const h = tiradorEn(actual.trazado, ev, tol, conTiradores(actual.trazado, previas))
        if (h) {
          estado = { doc, destino: actual.destino, trazado: actual.trazado, arrastre: { tipo: 'tirador', ...h }, cambiado: false }
          return
        }
        const a = anclaEn(actual.trazado, ev, tol)
        if (a) {
          const k = clave(a.sub, a.i)
          const claves = new Set(ev.mayus || previas.has(k) ? previas : [])
          if (ev.mayus && previas.has(k)) claves.delete(k)
          else claves.add(k)
          elegirAnclas(editor, actual.destino, claves)
          const punto = actual.trazado[a.sub].anclas[a.i]
          estado = { doc, destino: actual.destino, trazado: actual.trazado, arrastre: { tipo: 'anclas', inicio: ev, origen: punto, duplicar: false }, cambiado: false }
          return
        }
        const s = segmentoEn(actual.trazado, ev, tol)
        if (s) {
          const n = actual.trazado[s.sub].anclas.length
          elegirAnclas(editor, actual.destino, [...(ev.mayus ? previas : []), clave(s.sub, s.seg), clave(s.sub, (s.seg + 1) % n)])
          estado = { doc, destino: actual.destino, trazado: actual.trazado, arrastre: { tipo: 'segmento', inicio: ev, sub: s.sub, seg: s.seg, t: s.t }, cambiado: false }
          return
        }
      }

      let grupo = actual && componenteEn(actual.trazado, ev, tol)
      if (!grupo) {
        // Otra capa de forma bajo el puntero pasa a ser la activa.
        const capa = formaEn(doc, ev, tol)
        if (capa && !(ev.mayus && previas.size)) {
          if (doc.trazadoActivo) editor.elegirTrazado(null)
          editor.seleccionarCapa(capa.id, true)
          doc = editor.documento
          actual = trazadoEditable(editor)
          grupo = actual && componenteEn(actual.trazado, ev, tol)
        }
      }
      if (actual && grupo) {
        const suyas = clavesDe(actual.trazado, grupo)
        const yaElegido = suyas.every((k) => previas.has(k))
        let claves: Set<string>
        if (ev.mayus) {
          claves = new Set(previas)
          for (const k of suyas) if (yaElegido) claves.delete(k)
          else claves.add(k)
        } else claves = new Set(!directa && yaElegido ? previas : suyas)
        elegirAnclas(editor, actual.destino, claves)
        estado = { doc, destino: actual.destino, trazado: actual.trazado, arrastre: { tipo: 'anclas', inicio: ev, origen: ev, duplicar: ev.alt }, cambiado: false }
        return
      }
      estado = {
        doc, destino: actual?.destino ?? null, trazado: actual?.trazado ?? [], cambiado: false,
        arrastre: { tipo: 'marco', inicio: ev, fin: ev, previas: ev.mayus ? previas : new Set() },
      }
      if (actual && !ev.mayus) elegirAnclas(editor, actual.destino, [])
    },
    alMover(editor, ev) {
      if (arrastrarRadio.activo) return arrastrarRadio.mover(editor, ev)
      const e = estado
      if (!e) return
      const a = e.arrastre
      if (a.tipo === 'marco') {
        a.fin = ev
        if (e.destino) {
          const r = rectEntre(a.inicio, a.fin)
          const dentro = e.trazado.flatMap((s, sub) => {
            const tocadas = s.anclas.flatMap((p, i) => (contiene(r, p) ? [clave(sub, i)] : []))
            // La selección de trazado toma subtrazados enteros.
            return !directa && tocadas.length ? s.anclas.map((_, i) => clave(sub, i)) : tocadas
          })
          elegirAnclas(editor, e.destino, [...a.previas, ...dentro])
        }
        return editor.repintarVista()
      }
      if (!e.destino) return
      let nuevo: Documento
      if (a.tipo === 'tirador') {
        const p = e.trazado[a.sub].anclas[a.i]
        const q = ev.mayus ? limitarAngulo(p, ev) : ev
        nuevo = conDestinoVectorial(e.doc, e.destino, moverTirador(e.trazado, a.sub, a.i, a.cual, q, ev.alt))
      } else {
        let dx = ev.x - a.inicio.x, dy = ev.y - a.inicio.y
        if (!e.cambiado && Math.hypot(dx, dy) * editor.vista.escala < 3) return
        if (ev.mayus) {
          const q = limitarAngulo(a.inicio, ev)
          dx = q.x - a.inicio.x
          dy = q.y - a.inicio.y
        }
        if (a.tipo === 'segmento') nuevo = conDestinoVectorial(e.doc, e.destino, arrastrarSegmento(e.trazado, a.sub, a.seg, a.t, dx, dy))
        else {
          // El punto arrastrado se pega a guías y bordes; con un trazado entero, se mueve a píxel.
          if (a.origen !== a.inicio && !ev.ctrl) {
            const q = ajustarPunto(editor, { x: a.origen.x + dx, y: a.origen.y + dy })
            dx = q.x - a.origen.x
            dy = q.y - a.origen.y
          } else {
            dx = Math.round(dx)
            dy = Math.round(dy)
          }
          let claves = anclasElegidas(editor, e.destino)
          let trazado = e.trazado, doc = e.doc
          if (a.duplicar) {
            const subs = e.trazado.flatMap((s, sub) => (s.anclas.some((_, i) => claves.has(clave(sub, i))) ? [sub] : []))
            trazado = [...e.trazado, ...subs.map((k, i) => ({ ...e.trazado[k], op: i === 0 ? e.trazado[k].op ?? ('unir' as const) : e.trazado[k].op }))]
            claves = new Set(clavesDe(trazado, subs.map((_, i) => e.trazado.length + i)))
            doc = conDestinoVectorial(doc, e.destino, trazado)
          }
          nuevo = desplazarElegidas(doc, e.destino, trazado, claves, dx, dy)
        }
      }
      e.cambiado = true
      previsualizarVector(editor, nuevo, e.destino)
    },
    alSubir(editor) {
      if (arrastrarRadio.activo) return arrastrarRadio.soltar(editor)
      const e = estado
      estado = null
      if (!e) return
      if (e.cambiado && editor.previa) {
        const a = e.arrastre
        editor.confirmar(a.tipo === 'tirador' ? 'Mover tirador' : a.tipo === 'segmento' ? 'Mover segmento' : a.tipo === 'anclas' && a.duplicar ? 'Duplicar trazado' : 'Mover trazado', editor.previa)
      } else editor.repintarVista()
    },
    alCancelar() {
      estado = null
      arrastrarRadio.cancelar()
    },
    alTecla(editor, e) {
      if (e.key === 'Delete' || e.key === 'Backspace') return borrarElegidas(editor)
      if (e.key === 'Enter' || e.key === 'Escape') {
        const actual = trazadoEditable(editor)
        if (!actual || !anclasElegidas(editor, actual.destino).size) return false
        elegirAnclas(editor, actual.destino, [])
        return true
      }
      const d = FLECHAS[e.key]
      if (!d) return false
      const actual = trazadoEditable(editor, editor.visible)
      if (!actual) return false
      const claves = anclasElegidas(editor, actual.destino)
      if (!claves.size) return false
      const paso = e.shiftKey ? 10 : 1
      editor.ajustar('Mover puntos de ancla', desplazarElegidas(editor.visible, actual.destino, actual.trazado, claves, d[0] * paso, d[1] * paso))
      return true
    },
    dibujarGuia(g, _, vista) {
      const a = estado?.arrastre
      if (a?.tipo !== 'marco') return
      const r = rectEntre(a.inicio, a.fin)
      g.save()
      g.strokeStyle = '#3f8fff'
      g.setLineDash([3, 3])
      g.strokeRect(r.x * vista.escala + vista.x, r.y * vista.escala + vista.y, r.ancho * vista.escala, r.alto * vista.escala)
      g.restore()
    },
    enCurso: () => estado !== null,
  }
  return herramienta
}

export const seleccionTrazado = crearSeleccionDeTrazado(false)
export const seleccionDirecta = crearSeleccionDeTrazado(true)
/** La pluma la usa mientras se mantiene Ctrl. */
export const directaTemporal = crearSeleccionDeTrazado(true)
export type { EventoPuntero }
