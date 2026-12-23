// La pluma y sus variantes: pluma, forma libre, curvatura y añadir, eliminar y
// convertir puntos de ancla.
import { PenLine, PenTool, Spline } from 'lucide-react'
import {
  ancla, cambiarSubtrazado, clave, convertirEnEsquina, convertirEnSuave, curvaturaAutomatica, distancia, insertarAncla,
  invertirSubtrazado, moverAnclas, moverTirador, quitarAncla, type Ancla, type Subtrazado, type Trazado,
} from '../../trazado/modelo.ts'
import { ajustarCurvas } from '../../trazado/ajuste.ts'
import { conDestinoVectorial, destinoActual, leerDestino, claveDestino, type Destino } from '../../trazado/vectores.ts'
import { limitarAngulo } from '../../seleccion/poligono.ts'
import { ajustarPunto } from '../imanes.ts'
import { IconoAnadirAncla, IconoConvertirAncla, IconoEliminarAncla } from '../iconos.ts'
import {
  anclaEn, colocarTrazado, conTiradores, anclasElegidas, elegirAnclas, previsualizarVector, segmentoEn, tiradorEn,
  tolerancia, trazadoEditable,
} from './comun.ts'
import { borrarElegidas, directaTemporal } from './seleccionTrazado.ts'
import type { Editor } from '../../nucleo/editor.ts'
import type { Documento, Punto, Vista } from '../../nucleo/tipos.ts'
import type { EventoPuntero, Herramienta } from '../tipos.ts'

const opcionModoPluma = {
  tipo: 'lista' as const, clave: 'modo', etiqueta: 'Modo', porDefecto: 'trazado',
  valores: [{ valor: 'forma', nombre: 'Forma' }, { valor: 'trazado', nombre: 'Trazado' }],
}

/** El subtrazado que se está dibujando, si sigue existiendo y abierto. */
function enCurso(editor: Editor): { destino: Destino; trazado: Trazado; sub: number } | null {
  const p = editor.pluma
  if (!p) return null
  const trazado = leerDestino(editor.documento, p.destino)
  const actual = destinoActual(editor.documento)
  const s = trazado?.[p.sub]
  if (trazado && s && !s.cerrado && actual && claveDestino(actual) === claveDestino(p.destino)) return { destino: p.destino, trazado, sub: p.sub }
  editor.pluma = null
  return null
}

const terminar = (editor: Editor): boolean => {
  if (!enCurso(editor)) return false
  editor.pluma = null
  editor.repintarVista()
  return true
}

/** Retroceso: quita el último punto del trazado que se está dibujando. */
function quitarUltimo(editor: Editor): boolean {
  const c = enCurso(editor)
  if (!c) return false
  const n = c.trazado[c.sub].anclas.length
  const t = quitarAncla(c.trazado, c.sub, n - 1)
  if (n === 1) editor.pluma = null
  editor.confirmar('Quitar punto de ancla', conDestinoVectorial(editor.documento, c.destino, t))
  return true
}

/** Extremo de un subtrazado abierto bajo el puntero. */
function extremoEn(t: Trazado, p: Punto, tol: number): { sub: number; alPrincipio: boolean } | null {
  for (let sub = t.length - 1; sub >= 0; sub--) {
    const s = t[sub]
    if (s.cerrado) continue
    if (distancia(s.anclas[s.anclas.length - 1], p) <= tol) return { sub, alPrincipio: false }
    if (distancia(s.anclas[0], p) <= tol) return { sub, alPrincipio: true }
  }
  return null
}

const conSub = (t: Trazado, sub: number, fn: (s: Subtrazado) => Subtrazado): Trazado => cambiarSubtrazado(t, sub, fn(t[sub]))
const conAncla = (t: Trazado, sub: number, i: number, a: Ancla) => conSub(t, sub, (s) => ({ ...s, anclas: s.anclas.map((x, j) => (j === i ? a : x)) }))

/** Qué haría un clic aquí: para el cursor y para ejecutarlo. */
function intencion(editor: Editor, p: Punto): 'cerrar' | 'continuar' | 'anadir' | 'eliminar' | 'nada' {
  const tol = tolerancia(editor)
  const auto = editor.opcion<boolean>('auto', 'pluma')
  const c = enCurso(editor)
  if (c) {
    const s = c.trazado[c.sub]
    if (s.anclas.length > 1 && distancia(s.anclas[0], p) <= tol) return 'cerrar'
    if (distancia(s.anclas[s.anclas.length - 1], p) <= tol) return 'continuar'
  }
  const e = trazadoEditable(editor)
  if (!e || !auto) return 'nada'
  if (!c && extremoEn(e.trazado, p, tol)) return 'continuar'
  if (anclaEn(e.trazado, p, tol)) return 'eliminar'
  return segmentoEn(e.trazado, p, tol) ? 'anadir' : 'nada'
}

/** Distintivo junto al puntero: más, menos o círculo. */
function distintivo(g: CanvasRenderingContext2D, v: Vista, p: Punto, que: string): void {
  if (que === 'nada' || que === 'continuar') return
  const x = p.x * v.escala + v.x + 10, y = p.y * v.escala + v.y + 10
  g.save()
  for (const [color, grosor] of [['#000000', 3], ['#ffffff', 1]] as const) {
    g.strokeStyle = color
    g.lineWidth = grosor
    g.beginPath()
    if (que === 'cerrar') g.arc(x, y, 3.5, 0, Math.PI * 2)
    else {
      g.moveTo(x - 4, y)
      g.lineTo(x + 4, y)
      if (que === 'anadir') {
        g.moveTo(x, y - 4)
        g.lineTo(x, y + 4)
      }
    }
    g.stroke()
  }
  g.restore()
}

interface Estado {
  doc: Documento
  destino: Destino
  sub: number
  i: number
  inicio: Punto
  etiqueta: string
  /** Arrastrar tira de curvas del ancla colocada. */
  tirar: boolean
  entradaPrevia?: Punto
  cerrando: boolean
}

function crearPluma(): Herramienta {
  let estado: Estado | null = null
  let conCtrl = false

  const iniciar = (editor: Editor, doc: Documento, datos: Omit<Estado, 'doc' | 'tirar' | 'cerrando' | 'inicio'> & Partial<Estado>, inicio: Punto) => {
    estado = { tirar: true, cerrando: false, ...datos, doc, inicio }
    previsualizarVector(editor, doc, datos.destino)
  }

  return {
    id: 'pluma',
    nombre: 'Pluma',
    tecla: 'P',
    icono: PenTool,
    cursor: 'crosshair',
    ayuda: 'Clic: esquina; arrastrar: curva; clic en el primer punto cierra. Alt rompe tiradores, Mayús 45°, Ctrl selecciona, Retroceso quita, Intro termina.',
    opciones: [
      opcionModoPluma,
      { tipo: 'casilla', clave: 'auto', etiqueta: 'Añadir/eliminar automático', porDefecto: true },
      { tipo: 'casilla', clave: 'elastica', etiqueta: 'Vista previa elástica', porDefecto: true },
    ],
    alBajar(editor, ev) {
      estado = null
      conCtrl = false
      if (ev.boton !== 0) return
      if (ev.ctrl) {
        conCtrl = true
        return directaTemporal.alBajar(editor, { ...ev, ctrl: false })
      }
      const tol = tolerancia(editor)
      const c = enCurso(editor)
      let p = ajustarPunto(editor, ev)
      if (c) {
        const s = c.trazado[c.sub]
        const n = s.anclas.length
        const ultimo = s.anclas[n - 1]
        if (n > 1 && distancia(s.anclas[0], ev) <= tol) {
          // Cerrar: arrastrando se curva el segmento que llega al primer punto.
          const t = conSub(c.trazado, c.sub, (x) => ({ ...x, cerrado: true }))
          iniciar(editor, conDestinoVectorial(editor.documento, c.destino, t), { destino: c.destino, sub: c.sub, i: 0, etiqueta: 'Cerrar trazado', cerrando: true, entradaPrevia: s.anclas[0].sal }, s.anclas[0])
          return
        }
        if (distancia(ultimo, ev) <= tol) {
          // Sobre el último: Alt quita su tirador de salida; arrastrando se rehace.
          const t = conAncla(c.trazado, c.sub, n - 1, ancla(ultimo, ultimo.ent))
          iniciar(editor, conDestinoVectorial(editor.documento, c.destino, t), { destino: c.destino, sub: c.sub, i: n - 1, etiqueta: 'Cambiar tirador', entradaPrevia: ultimo.ent, cerrando: false }, ultimo)
          if (estado) (estado as Estado).entradaPrevia = ultimo.ent
          return
        }
        if (ev.mayus) p = limitarAngulo(ultimo, ev)
      }
      const e = trazadoEditable(editor)
      const auto = editor.opcion<boolean>('auto', 'pluma')
      if (e && auto) {
        const extremo = !c && extremoEn(e.trazado, ev, tol)
        if (extremo) {
          // Continuar un trazado abierto: si se toma por el principio, se da la vuelta.
          let t = e.trazado
          if (extremo.alPrincipio) t = conSub(t, extremo.sub, invertirSubtrazado)
          const i = t[extremo.sub].anclas.length - 1
          const a = t[extremo.sub].anclas[i]
          editor.pluma = { destino: e.destino, sub: extremo.sub }
          iniciar(editor, conDestinoVectorial(editor.documento, e.destino, t), { destino: e.destino, sub: extremo.sub, i, etiqueta: 'Continuar trazado' }, a)
          return
        }
        const a = anclaEn(e.trazado, ev, tol)
        if (a) {
          if (ev.alt) {
            const t = convertirEnEsquina(e.trazado, a.sub, a.i)
            iniciar(editor, conDestinoVectorial(editor.documento, e.destino, t), { destino: e.destino, sub: a.sub, i: a.i, etiqueta: 'Convertir punto de ancla' }, e.trazado[a.sub].anclas[a.i])
          } else {
            if (c && a.sub === c.sub) editor.pluma = c.trazado[c.sub].anclas.length > 1 ? editor.pluma : null
            editor.confirmar('Eliminar punto de ancla', conDestinoVectorial(editor.documento, e.destino, quitarAncla(e.trazado, a.sub, a.i)))
          }
          return
        }
        const s = segmentoEn(e.trazado, ev, tol)
        if (s) return editor.confirmar('Añadir punto de ancla', conDestinoVectorial(editor.documento, e.destino, insertarAncla(e.trazado, s.sub, s.seg, s.t)))
      }
      if (c) {
        const t = conSub(c.trazado, c.sub, (s) => ({ ...s, anclas: [...s.anclas, ancla(p)] }))
        iniciar(editor, conDestinoVectorial(editor.documento, c.destino, t), { destino: c.destino, sub: c.sub, i: t[c.sub].anclas.length - 1, etiqueta: 'Añadir punto de ancla' }, p)
        return
      }
      const colocado = colocarTrazado(editor, editor.documento, [{ anclas: [ancla(p)], cerrado: false }], editor.opcion<'forma' | 'trazado'>('modo', 'pluma'), 'Forma')
      if (!colocado) return
      editor.pluma = { destino: colocado.destino, sub: colocado.sub }
      iniciar(editor, colocado.doc, { destino: colocado.destino, sub: colocado.sub, i: 0, etiqueta: 'Trazado nuevo' }, p)
    },
    alMover(editor, ev) {
      if (conCtrl) return directaTemporal.alMover(editor, { ...ev, ctrl: false })
      const e = estado
      if (!e || !e.tirar || distancia(e.inicio, ev) * editor.vista.escala < 3) return
      const t = leerDestino(e.doc, e.destino)!
      const a = t[e.sub].anclas[e.i]
      const q = ev.mayus ? limitarAngulo(a, ev) : ev
      const espejo = { x: 2 * a.x - q.x, y: 2 * a.y - q.y }
      // Al cerrar, el arrastre define el tirador de llegada; con Alt no se toca el otro.
      const nueva = e.cerrando
        ? ancla(a, espejo, ev.alt ? e.entradaPrevia : q, !ev.alt)
        : ancla(a, ev.alt ? e.entradaPrevia ?? a.ent : espejo, q, !ev.alt)
      if (!ev.alt && !e.cerrando) e.entradaPrevia = espejo
      previsualizarVector(editor, conDestinoVectorial(e.doc, e.destino, conAncla(t, e.sub, e.i, nueva)), e.destino)
    },
    alSubir(editor, ev) {
      if (conCtrl) {
        conCtrl = false
        return directaTemporal.alSubir(editor, ev)
      }
      const e = estado
      estado = null
      if (!e || !editor.previa) return
      if (e.cerrando) editor.pluma = null
      editor.confirmar(e.etiqueta, editor.previa)
    },
    alCancelar(editor) {
      if (conCtrl) {
        conCtrl = false
        return directaTemporal.alCancelar(editor)
      }
      estado = null
    },
    alPasar(editor) {
      editor.repintarVista()
    },
    alTecla(editor, e) {
      if (e.key === 'Enter' || e.key === 'Escape') return terminar(editor) || directaTemporal.alTecla!(editor, e)
      if (e.key === 'Backspace' || e.key === 'Delete') return quitarUltimo(editor) || borrarElegidas(editor)
      return directaTemporal.alTecla!(editor, e)
    },
    dibujarGuia(g, editor, vista, puntero) {
      directaTemporal.dibujarGuia?.(g, editor, vista, puntero)
      if (!puntero || estado || editor.enGesto) return
      const c = enCurso(editor)
      if (c && editor.opcion<boolean>('elastica', 'pluma')) {
        const s = c.trazado[c.sub]
        const a = s.anclas[s.anclas.length - 1]
        const b = a.sal ?? a
        const X = (p: Punto) => p.x * vista.escala + vista.x, Y = (p: Punto) => p.y * vista.escala + vista.y
        g.save()
        g.strokeStyle = '#3f8fff'
        g.lineWidth = 1
        g.beginPath()
        g.moveTo(X(a), Y(a))
        g.bezierCurveTo(X(b), Y(b), X(puntero), Y(puntero), X(puntero), Y(puntero))
        g.stroke()
        g.restore()
      }
      distintivo(g, vista, puntero, intencion(editor, puntero))
    },
    cursorEn: () => 'crosshair',
    enCurso: () => estado !== null || conCtrl,
  }
}

export const pluma = crearPluma()

function crearPlumaLibre(): Herramienta {
  let puntos: Punto[] | null = null
  let continuar: { destino: Destino; trazado: Trazado; sub: number; alPrincipio: boolean } | null = null

  return {
    id: 'pluma-libre',
    nombre: 'Pluma de forma libre',
    tecla: 'P',
    icono: PenLine,
    cursor: 'crosshair',
    ayuda: 'Dibuja a mano alzada: el trazo se convierte en curvas. Termina sobre el principio para cerrar.',
    opciones: [
      opcionModoPluma,
      { tipo: 'numero', clave: 'ajuste', etiqueta: 'Ajuste de curva', min: 1, max: 10, sufijo: 'px', porDefecto: 2 },
    ],
    alBajar(editor, ev) {
      puntos = null
      continuar = null
      if (ev.boton !== 0) return
      const e = trazadoEditable(editor)
      const extremo = e && extremoEn(e.trazado, ev, tolerancia(editor))
      if (e && extremo) continuar = { ...e, ...extremo }
      puntos = [{ x: ev.x, y: ev.y }]
    },
    alMover(editor, ev) {
      if (!puntos) return
      puntos.push({ x: ev.x, y: ev.y })
      editor.repintarVista()
    },
    alSubir(editor) {
      const p = puntos
      puntos = null
      if (!p || p.length < 2) return editor.repintarVista()
      const error = editor.opcion<number>('ajuste', 'pluma-libre') / editor.vista.escala
      const cierra = p.length > 5 && distancia(p[0], p[p.length - 1]) <= tolerancia(editor) * 2
      const s = ajustarCurvas(p, error, cierra && !continuar)
      if (!s) return editor.repintarVista()
      if (continuar) {
        const { destino, trazado, sub, alPrincipio } = continuar
        const base = alPrincipio ? invertirSubtrazado(trazado[sub]) : trazado[sub]
        const fin = base.anclas[base.anclas.length - 1]
        const unida: Subtrazado = {
          ...base, cerrado: distancia(p[p.length - 1], base.anclas[0]) <= tolerancia(editor) * 2,
          anclas: [...base.anclas.slice(0, -1), ancla(fin, fin.ent, s.anclas[0].sal), ...s.anclas.slice(1)],
        }
        return editor.confirmar('Continuar trazado', conDestinoVectorial(editor.documento, destino, cambiarSubtrazado(trazado, sub, unida)))
      }
      const c = colocarTrazado(editor, editor.documento, [s], editor.opcion<'forma' | 'trazado'>('modo', 'pluma-libre'), 'Forma')
      if (c) editor.confirmar('Pluma de forma libre', c.doc)
    },
    alCancelar() { puntos = null },
    dibujarGuia(g, _, v) {
      if (!puntos) return
      g.save()
      g.strokeStyle = '#3f8fff'
      g.beginPath()
      puntos.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p.x * v.escala + v.x, p.y * v.escala + v.y))
      g.stroke()
      g.restore()
    },
    enCurso: () => puntos !== null,
  }
}

function crearPlumaCurvatura(): Herramienta {
  let estado: { doc: Documento; destino: Destino; sub: number; i: number; inicio: Punto; etiqueta: string; cambiado: boolean; nuevo: boolean } | null = null

  const curvar = (t: Trazado, sub: number) => conSub(t, sub, curvaturaAutomatica)

  return {
    id: 'pluma-curvatura',
    nombre: 'Pluma de curvatura',
    tecla: 'P',
    icono: Spline,
    cursor: 'crosshair',
    ayuda: 'Cada clic añade un punto y la curva pasa por todos. Doble clic: esquina; arrastra un punto para moverlo; clic en el primero cierra.',
    opciones: [opcionModoPluma],
    alBajar(editor, ev) {
      estado = null
      if (ev.boton !== 0) return
      const tol = tolerancia(editor)
      const c = enCurso(editor)
      const e = trazadoEditable(editor)
      const a = e && anclaEn(e.trazado, ev, tol)
      if (e && a) {
        const doble = (ev.clics ?? 1) === 2 || ev.alt
        const s = e.trazado[a.sub]
        const punto = s.anclas[a.i]
        elegirAnclas(editor, e.destino, [clave(a.sub, a.i)])
        let t = e.trazado, etiqueta = 'Mover punto de ancla', cambiado = false
        if (doble) {
          // Alterna entre punto suave y esquina.
          t = curvar(conAncla(t, a.sub, a.i, { x: punto.x, y: punto.y, ...(!punto.suave && { suave: true }) }), a.sub)
          etiqueta = 'Convertir punto de ancla'
          cambiado = true
        } else if (c && a.sub === c.sub && a.i === 0 && s.anclas.length > 2) {
          t = curvar(conSub(t, a.sub, (x) => ({ ...x, cerrado: true })), a.sub)
          editor.pluma = null
          etiqueta = 'Cerrar trazado'
          cambiado = true
        }
        const doc = conDestinoVectorial(editor.documento, e.destino, t)
        estado = { doc, destino: e.destino, sub: a.sub, i: a.i, inicio: punto, etiqueta, cambiado, nuevo: false }
        previsualizarVector(editor, doc, e.destino)
        return
      }
      const p = ajustarPunto(editor, ev)
      const nueva: Ancla = { x: p.x, y: p.y, suave: true }
      let doc: Documento, destino: Destino, sub: number
      if (c) {
        const t = curvar(conSub(c.trazado, c.sub, (s) => ({ ...s, anclas: [...s.anclas, nueva] })), c.sub)
        ;({ destino, sub } = c)
        doc = conDestinoVectorial(editor.documento, destino, t)
      } else {
        const colocado = colocarTrazado(editor, editor.documento, [{ anclas: [nueva], cerrado: false }], editor.opcion<'forma' | 'trazado'>('modo', 'pluma-curvatura'), 'Forma')
        if (!colocado) return
        ;({ doc, destino, sub } = colocado)
        editor.pluma = { destino, sub }
      }
      const i = leerDestino(doc, destino)![sub].anclas.length - 1
      elegirAnclas(editor, destino, [clave(sub, i)])
      estado = { doc, destino, sub, i, inicio: p, etiqueta: 'Añadir punto de ancla', cambiado: true, nuevo: true }
      previsualizarVector(editor, doc, destino)
    },
    alMover(editor, ev) {
      const e = estado
      if (!e || distancia(e.inicio, ev) * editor.vista.escala < 3) return
      const t = leerDestino(e.doc, e.destino)!
      const a = t[e.sub].anclas[e.i]
      const movido = curvar(moverAnclas(t, new Set([clave(e.sub, e.i)]), ev.x - a.x, ev.y - a.y), e.sub)
      e.cambiado = true
      previsualizarVector(editor, conDestinoVectorial(e.doc, e.destino, movido), e.destino)
    },
    alSubir(editor) {
      const e = estado
      estado = null
      if (!e) return
      if (e.cambiado && editor.previa) editor.confirmar(e.etiqueta, editor.previa)
      else editor.descartarPrevia()
    },
    alCancelar() { estado = null },
    alPasar: (editor) => editor.repintarVista(),
    alTecla(editor, e) {
      if (e.key === 'Enter' || e.key === 'Escape') return terminar(editor)
      if (e.key !== 'Backspace' && e.key !== 'Delete') return directaTemporal.alTecla!(editor, e)
      const actual = trazadoEditable(editor)
      const elegidas = actual && anclasElegidas(editor, actual.destino)
      if (actual && elegidas?.size === 1) {
        const [sub, i] = [...elegidas][0].split(':').map(Number)
        if (actual.trazado[sub]?.anclas[i]) {
          let t = quitarAncla(actual.trazado, sub, i)
          if (t[sub]) t = curvar(t, sub)
          elegirAnclas(editor, actual.destino, [])
          editor.confirmar('Eliminar punto de ancla', conDestinoVectorial(editor.documento, actual.destino, t))
          return true
        }
      }
      return quitarUltimo(editor)
    },
    enCurso: () => estado !== null,
  }
}

export const plumaLibre = crearPlumaLibre()
export const plumaCurvatura = crearPlumaCurvatura()

/** Añadir, eliminar y convertir puntos sobre el trazado en uso. */
function herramientaDePunto(que: 'anadir' | 'eliminar' | 'convertir'): Herramienta {
  let estado: { doc: Documento; destino: Destino; sub: number; i: number; cual?: 'ent' | 'sal'; inicio: Punto; cambiado: boolean; etiqueta: string } | null = null
  const DATOS = {
    anadir: { id: 'anadir-ancla', nombre: 'Añadir punto de ancla', icono: IconoAnadirAncla, ayuda: 'Haz clic en un trazado para añadir un punto sin cambiar su forma.' },
    eliminar: { id: 'eliminar-ancla', nombre: 'Eliminar punto de ancla', icono: IconoEliminarAncla, ayuda: 'Haz clic en un punto para quitarlo; sus vecinos quedan unidos.' },
    convertir: { id: 'convertir-ancla', nombre: 'Convertir punto de ancla', icono: IconoConvertirAncla, ayuda: 'Clic en un punto: esquina. Arrastra desde él: curva. Arrastra un tirador: lo separa.' },
  }[que]

  return {
    ...DATOS,
    tecla: 'P',
    cursor: 'crosshair',
    opciones: [],
    alBajar(editor, ev) {
      estado = null
      if (ev.boton !== 0) return
      const e = trazadoEditable(editor)
      if (!e) return editor.avisar('No hay ningún trazado activo. Elige una capa de forma o un trazado del panel Trazados.')
      const tol = tolerancia(editor)
      const a = anclaEn(e.trazado, ev, tol)
      const base = { destino: e.destino, inicio: ev, cambiado: false }
      if (que === 'eliminar') {
        if (a) editor.confirmar('Eliminar punto de ancla', conDestinoVectorial(editor.documento, e.destino, quitarAncla(e.trazado, a.sub, a.i)))
        return
      }
      if (que === 'anadir') {
        const s = !a && segmentoEn(e.trazado, ev, tol)
        if (!s) return
        const doc = conDestinoVectorial(editor.documento, e.destino, insertarAncla(e.trazado, s.sub, s.seg, s.t))
        estado = { ...base, doc, sub: s.sub, i: s.seg + 1, cambiado: true, etiqueta: 'Añadir punto de ancla' }
        elegirAnclas(editor, e.destino, [clave(s.sub, s.seg + 1)])
        return previsualizarVector(editor, doc, e.destino)
      }
      const h = tiradorEn(e.trazado, ev, tol, conTiradores(e.trazado, anclasElegidas(editor, e.destino)))
      if (h && !a) {
        estado = { ...base, ...h, doc: editor.documento, etiqueta: 'Mover tirador' }
        return
      }
      if (!a) {
        const s = segmentoEn(e.trazado, ev, tol)
        if (s) elegirAnclas(editor, e.destino, [clave(s.sub, s.seg), clave(s.sub, (s.seg + 1) % e.trazado[s.sub].anclas.length)])
        return
      }
      elegirAnclas(editor, e.destino, [clave(a.sub, a.i)])
      estado = { ...base, doc: editor.documento, sub: a.sub, i: a.i, etiqueta: 'Convertir punto de ancla' }
    },
    alMover(editor, ev) {
      const e = estado
      if (!e || distancia(e.inicio, ev) * editor.vista.escala < 3) return
      const t = leerDestino(e.doc, e.destino)!
      let nuevo: Trazado
      if (e.cual) nuevo = moverTirador(t, e.sub, e.i, e.cual, ev, true)
      else {
        const a = t[e.sub].anclas[e.i]
        const q = que === 'anadir' ? { x: a.x + ev.x - e.inicio.x, y: a.y + ev.y - e.inicio.y } : ev
        nuevo = que === 'anadir'
          ? moverAnclas(t, new Set([clave(e.sub, e.i)]), q.x - a.x, q.y - a.y)
          : conAncla(t, e.sub, e.i, ancla(a, { x: 2 * a.x - q.x, y: 2 * a.y - q.y }, q, true))
      }
      e.cambiado = true
      previsualizarVector(editor, conDestinoVectorial(e.doc, e.destino, nuevo), e.destino)
    },
    alSubir(editor) {
      const e = estado
      estado = null
      if (!e) return
      if (e.cambiado && editor.previa) return editor.confirmar(e.etiqueta, editor.previa)
      // Un clic sin arrastrar en «Convertir» deja una esquina (o suaviza la que ya lo era).
      if (que === 'convertir' && !e.cual) {
        const t = leerDestino(e.doc, e.destino)!
        const a = t[e.sub].anclas[e.i]
        const nuevo = a.ent || a.sal ? convertirEnEsquina(t, e.sub, e.i) : convertirEnSuave(t, e.sub, e.i)
        editor.confirmar(e.etiqueta, conDestinoVectorial(e.doc, e.destino, nuevo))
      }
    },
    alCancelar() { estado = null },
    alTecla: (editor, e) => directaTemporal.alTecla!(editor, e),
    enCurso: () => estado !== null,
  }
}

export const anadirAncla = herramientaDePunto('anadir')
export const eliminarAncla = herramientaDePunto('eliminar')
export const convertirAncla = herramientaDePunto('convertir')
export type { EventoPuntero }
