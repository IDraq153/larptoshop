// Las tres variantes del lazo: libre, poligonal y magnético, como en Photoshop.
import { Lasso, LassoSelect, Magnet } from 'lucide-react'
import { modoDeTeclas, type ModoSeleccion } from '../seleccion/mascara.ts'
import { seleccionPoligono } from '../seleccion/formas.ts'
import { tramoMagnetico } from '../seleccion/iman.ts'
import { limitarAngulo } from '../seleccion/poligono.ts'
import { contexto } from '../nucleo/lienzo.ts'
import {
  aplicarSeleccion, arrastreDeContorno, dentroDeSeleccion, muestraDeImagen, opcionCalado, opcionModo, opcionSuavizado,
} from './comunSeleccion.ts'
import type { Editor } from '../nucleo/editor.ts'
import type { Punto, Vista } from '../nucleo/tipos.ts'
import type { EventoPuntero, Herramienta } from './tipos.ts'

/** Distancia en pantalla al primer punto a la que un clic cierra el contorno. */
const CIERRE = 8
const UMBRAL = 3

const modoDe = (editor: Editor, id: string, e: EventoPuntero) =>
  modoDeTeclas(editor.opcion<string>('modo', id) as ModoSeleccion, e.mayus, e.alt)

const enPantalla = (v: Vista, p: Punto) => ({ x: p.x * v.escala + v.x, y: p.y * v.escala + v.y })

function trazar(g: CanvasRenderingContext2D, vista: Vista, puntos: readonly Punto[]): void {
  if (puntos.length < 2) return
  g.beginPath()
  puntos.forEach((p, i) => {
    const q = enPantalla(vista, p)
    if (i) g.lineTo(q.x, q.y)
    else g.moveTo(q.x, q.y)
  })
  g.lineWidth = 1
  g.setLineDash([])
  g.strokeStyle = '#000000'
  g.stroke()
  g.setLineDash([4, 4])
  g.strokeStyle = '#ffffff'
  g.stroke()
  g.setLineDash([])
}

function marcar(g: CanvasRenderingContext2D, vista: Vista, p: Punto, lado: number, relleno = '#ffffff'): void {
  const q = enPantalla(vista, p)
  g.fillStyle = relleno
  g.strokeStyle = '#000000'
  g.lineWidth = 1
  g.fillRect(q.x - lado / 2, q.y - lado / 2, lado, lado)
  g.strokeRect(q.x - lado / 2, q.y - lado / 2, lado, lado)
}

/** Señal de que un clic aquí cierra: un círculo junto al puntero. */
function senalDeCierre(g: CanvasRenderingContext2D, vista: Vista, primero: Punto, puntero: Punto): void {
  const q = enPantalla(vista, puntero)
  marcar(g, vista, primero, 9, '#3f7fd6')
  for (const [color, ancho] of [['#000000', 3], ['#ffffff', 1.5]] as const) {
    g.strokeStyle = color
    g.lineWidth = ancho
    g.beginPath()
    g.arc(q.x + 12, q.y + 12, 4, 0, Math.PI * 2)
    g.stroke()
  }
}

// ---- Lazo libre ----

interface Libre {
  modo: ModoSeleccion
  puntos: Punto[]
  inicio: Punto
  cursor: Punto
  abajo: boolean
  arrastrado: boolean
  /** Alt ya se soltó desde el principio: a partir de ahí pulsarlo da tramos rectos. */
  altLibre: boolean
  recto: boolean
  contorno: ReturnType<typeof arrastreDeContorno> | null
}

let libre: Libre | null = null

function terminarLibre(editor: Editor): void {
  if (!libre) return
  const { puntos, modo } = libre
  libre = null
  const { ancho, alto } = editor.documento
  aplicarSeleccion(editor, 'lazo', seleccionPoligono(ancho, alto, puntos), modo, 'Lazo')
}

const anadir = (puntos: Punto[], p: Punto) => {
  const u = puntos[puntos.length - 1]
  if (!u || u.x !== p.x || u.y !== p.y) puntos.push({ x: p.x, y: p.y })
}

export const lazo: Herramienta = {
  id: 'lazo',
  nombre: 'Lazo',
  tecla: 'L',
  icono: Lasso,
  cursor: 'crosshair',
  ayuda: 'Dibuja el contorno. Con Alt durante el trazo, tramos rectos. Al empezar: Mayús suma, Alt resta.',
  opciones: [opcionModo, opcionCalado, opcionSuavizado],
  alBajar(editor, e) {
    if (e.boton !== 0) return
    if (libre) {
      // Contorno a medias por los tramos rectos: el clic añade un vértice.
      libre.abajo = true
      libre.recto = false
      anadir(libre.puntos, e)
      return editor.repintarVista()
    }
    const modo = modoDe(editor, 'lazo', e)
    libre = {
      modo, puntos: [{ x: e.x, y: e.y }], inicio: { x: e.sx, y: e.sy }, cursor: { x: e.x, y: e.y },
      abajo: true, arrastrado: false, altLibre: !e.alt, recto: false,
      contorno: modo === 'reemplazar' && dentroDeSeleccion(editor.documento, e) ? arrastreDeContorno(editor, e) : null,
    }
  },
  alMover(editor, e) {
    if (!libre) return
    if (!e.alt) libre.altLibre = true
    if (Math.hypot(e.sx - libre.inicio.x, e.sy - libre.inicio.y) >= UMBRAL) libre.arrastrado = true
    if (libre.contorno) {
      if (libre.arrastrado) libre.contorno.mover(e)
      return
    }
    libre.cursor = { x: e.x, y: e.y }
    const recto = e.alt && libre.altLibre
    // Al soltar Alt sin soltar el ratón, el tramo recto se fija y sigue a mano alzada.
    if (!recto) anadir(libre.puntos, e)
    libre.recto = recto
    editor.repintarVista()
  },
  alPasar(editor, e) {
    if (!libre) return
    libre.cursor = { x: e.x, y: e.y }
    libre.recto = true
    editor.repintarVista()
  },
  alSubir(editor) {
    if (!libre) return
    libre.abajo = false
    if (libre.contorno) {
      const { contorno } = libre
      libre = null
      if (contorno.movido) return contorno.soltar()
      contorno.cancelar()
      return editor.deseleccionar()
    }
    if (!libre.arrastrado) {
      const { modo } = libre
      libre = null
      if (modo === 'reemplazar') editor.deseleccionar()
      return editor.repintarVista()
    }
    if (libre.recto) {
      anadir(libre.puntos, libre.cursor)
      return editor.repintarVista()
    }
    terminarLibre(editor)
  },
  alSoltarTecla(editor, e) {
    if (e.key === 'Alt' && libre && !libre.abajo) terminarLibre(editor)
  },
  alTecla(editor, e) {
    if (!libre || libre.abajo) return false
    if (e.key === 'Enter') terminarLibre(editor)
    else if (e.key === 'Escape') this.alSalir!(editor)
    else if (e.key === 'Backspace' || e.key === 'Delete') {
      libre.puntos.pop()
      if (!libre.puntos.length) libre = null
      editor.repintarVista()
    } else return false
    return true
  },
  enCurso: () => !!libre,
  alCancelar(editor) { this.alSalir!(editor) },
  alSalir(editor) {
    libre?.contorno?.cancelar()
    libre = null
    editor.repintarVista()
  },
  dibujarGuia(g, _, vista) {
    if (!libre || libre.contorno || !libre.arrastrado) return
    g.save()
    trazar(g, vista, libre.recto ? [...libre.puntos, libre.cursor] : libre.puntos)
    g.restore()
  },
}

// ---- Lazo poligonal ----

interface Poligono {
  modo: ModoSeleccion
  puntos: Punto[]
  cursor: Punto
  abajo: boolean
  altLibre: boolean
  contorno: ReturnType<typeof arrastreDeContorno> | null
}

let poli: Poligono | null = null

/** Verdadero si el puntero está sobre el primer punto y ya hay con qué cerrar. */
const sobreElPrimero = (editor: Editor, puntos: readonly Punto[], p: Punto) =>
  puntos.length >= 3 && Math.hypot(p.x - puntos[0].x, p.y - puntos[0].y) * editor.vista.escala <= CIERRE

function cerrarPoligono(editor: Editor): void {
  if (!poli) return
  const { puntos, modo } = poli
  poli = null
  const { ancho, alto } = editor.documento
  aplicarSeleccion(editor, 'lazo-poligonal', seleccionPoligono(ancho, alto, puntos), modo, 'Lazo poligonal')
}

const siguiente = (puntos: readonly Punto[], e: EventoPuntero): Punto =>
  e.mayus ? limitarAngulo(puntos[puntos.length - 1], e) : { x: e.x, y: e.y }

export const lazoPoligonal: Herramienta = {
  id: 'lazo-poligonal',
  nombre: 'Lazo poligonal',
  tecla: 'L',
  icono: LassoSelect,
  cursor: 'crosshair',
  ayuda: 'Clic a clic. Mayús 45°, Alt a mano alzada, Retroceso quita un punto; doble clic, Intro o el primer punto cierran; Esc cancela.',
  opciones: [opcionModo, opcionCalado, opcionSuavizado],
  alBajar(editor, e) {
    if (e.boton !== 0) return
    if (!poli) {
      const modo = modoDe(editor, 'lazo-poligonal', e)
      poli = {
        modo, puntos: [{ x: e.x, y: e.y }], cursor: { x: e.x, y: e.y }, abajo: true, altLibre: !e.alt,
        contorno: modo === 'reemplazar' && dentroDeSeleccion(editor.documento, e) ? arrastreDeContorno(editor, e) : null,
      }
      return editor.repintarVista()
    }
    poli.abajo = true
    if ((e.clics ?? 1) >= 2 || e.ctrl || sobreElPrimero(editor, poli.puntos, e)) return cerrarPoligono(editor)
    anadir(poli.puntos, siguiente(poli.puntos, e))
    poli.cursor = { x: e.x, y: e.y }
    editor.repintarVista()
  },
  alMover(editor, e) {
    if (!poli) return
    if (!e.alt) poli.altLibre = true
    if (poli.contorno) {
      poli.contorno.mover(e)
      return
    }
    poli.cursor = { x: e.x, y: e.y }
    if (e.alt && poli.altLibre) anadir(poli.puntos, e)
    editor.repintarVista()
  },
  alPasar(editor, e) {
    if (!poli) return
    poli.cursor = siguiente(poli.puntos, e)
    editor.repintarVista()
  },
  alSubir() {
    if (!poli) return
    poli.abajo = false
    const { contorno } = poli
    if (!contorno) return
    // Sin arrastrar, el clic dentro de la selección empieza un contorno nuevo.
    if (contorno.movido) {
      poli = null
      contorno.soltar()
    } else {
      contorno.cancelar()
      poli.contorno = null
    }
  },
  alTecla(editor, e) {
    if (!poli) return false
    if (e.key === 'Enter') cerrarPoligono(editor)
    else if (e.key === 'Escape') this.alSalir!(editor)
    else if (e.key === 'Backspace' || e.key === 'Delete') {
      poli.puntos.pop()
      if (!poli.puntos.length) poli = null
      editor.repintarVista()
    } else return false
    return true
  },
  enCurso: () => !!poli,
  alCancelar(editor) { this.alSalir!(editor) },
  alSalir(editor) {
    poli?.contorno?.cancelar()
    poli = null
    editor.repintarVista()
  },
  dibujarGuia(g, editor, vista) {
    if (!poli || poli.contorno) return
    g.save()
    trazar(g, vista, [...poli.puntos, poli.cursor])
    marcar(g, vista, poli.puntos[0], 5)
    if (sobreElPrimero(editor, poli.puntos, poli.cursor)) senalDeCierre(g, vista, poli.puntos[0], poli.cursor)
    g.restore()
  },
}

// ---- Lazo magnético ----

interface Magnetico {
  modo: ModoSeleccion
  anclas: Punto[]
  /** tramos[i] va del ancla i a la i + 1. */
  tramos: Punto[][]
  /** Recorrido del puntero desde la última ancla. */
  recorrido: Punto[]
  vivo: Punto[]
  cursor: Punto
  abajo: boolean
  altLibre: boolean
  contorno: ReturnType<typeof arrastreDeContorno> | null
}

let iman: Magnetico | null = null

/** Lado máximo de la ventana en la que se busca el camino. */
const VENTANA = 480

/** Camino pegado a los bordes desde `ancla`, siguiendo el recorrido del puntero. */
function buscar(editor: Editor, ancla: Punto, recorrido: Punto[], pegar = true): Punto[] {
  const doc = editor.documento
  const o = editor.opciones['lazo-magnetico']
  const anchura = o.anchura as number
  const fin = recorrido[recorrido.length - 1] ?? ancla
  const margen = anchura + 3
  const puntos = [ancla, ...recorrido]
  const x0 = Math.max(0, Math.floor(Math.min(...puntos.map((p) => p.x)) - margen))
  const y0 = Math.max(0, Math.floor(Math.min(...puntos.map((p) => p.y)) - margen))
  const x1 = Math.min(doc.ancho, Math.ceil(Math.max(...puntos.map((p) => p.x)) + margen))
  const y1 = Math.min(doc.alto, Math.ceil(Math.max(...puntos.map((p) => p.y)) + margen))
  // Un salto enorme (o fuera del documento) se une en línea recta.
  if (x1 - x0 < 2 || y1 - y0 < 2 || (x1 - x0) * (y1 - y0) > VENTANA * VENTANA) return [ancla, fin]
  const { lienzo } = muestraDeImagen(doc, true)
  const datos = contexto(lienzo, true).getImageData(x0, y0, x1 - x0, y1 - y0).data
  const local = (p: Punto) => ({ x: p.x - x0, y: p.y - y0 })
  return tramoMagnetico(datos, x1 - x0, y1 - y0, local(ancla), recorrido.map(local), { anchura, contraste: o.contraste as number }, pegar)
    .map((p) => ({ x: p.x + x0, y: p.y + y0 }))
}

const distancia = (a: Punto, b: Punto) => Math.hypot(a.x - b.x, a.y - b.y)

function fijarTramo(m: Magnetico, tramo: Punto[]): void {
  const fin = tramo[tramo.length - 1]
  m.anclas.push(fin)
  m.tramos.push(tramo)
  // Del recorrido solo queda lo posterior a la nueva ancla.
  let corte = 0
  m.recorrido.forEach((p, i) => { if (distancia(p, fin) <= distancia(m.recorrido[corte], fin)) corte = i })
  m.recorrido = m.recorrido.slice(corte + 1)
  m.vivo = []
}

function seguir(editor: Editor, p: Punto): void {
  const m = iman!
  const o = editor.opciones['lazo-magnetico']
  const anchura = o.anchura as number
  m.cursor = { x: p.x, y: p.y }
  const ultimo = m.recorrido[m.recorrido.length - 1]
  if (!ultimo || distancia(ultimo, p) >= 1) m.recorrido.push({ x: p.x, y: p.y })
  else m.recorrido[m.recorrido.length - 1] = { x: p.x, y: p.y }
  m.vivo = buscar(editor, m.anclas[m.anclas.length - 1], m.recorrido)
  // Anclas automáticas: cuanto mayor la frecuencia, más juntas.
  const separacion = Math.max(10, Math.round(110 - (o.frecuencia as number)))
  for (let i = 0; i < 8 && m.vivo.length > separacion + anchura * 2; i++) {
    fijarTramo(m, m.vivo.slice(0, separacion + 1))
    m.recorrido.push({ x: p.x, y: p.y })
    m.vivo = buscar(editor, m.anclas[m.anclas.length - 1], m.recorrido)
  }
  editor.repintarVista()
}

const contornoDe = (m: Magnetico): Punto[] => [m.anclas[0], ...m.tramos.flat()]

function cerrarIman(editor: Editor, recto: boolean): void {
  const m = iman
  if (!m) return
  iman = null
  const primero = m.anclas[0], ultimo = m.anclas[m.anclas.length - 1]
  let final = [primero]
  if (!recto && distancia(primero, ultimo) > 2) {
    const pasos = Math.ceil(distancia(primero, ultimo) / 8)
    const linea = Array.from({ length: pasos }, (_, i) => ({
      x: ultimo.x + ((primero.x - ultimo.x) * (i + 1)) / pasos, y: ultimo.y + ((primero.y - ultimo.y) * (i + 1)) / pasos,
    }))
    final = buscar(editor, ultimo, linea, false)
  }
  const { ancho, alto } = editor.documento
  aplicarSeleccion(editor, 'lazo-magnetico', seleccionPoligono(ancho, alto, [...contornoDe(m), ...final]), m.modo, 'Lazo magnético')
}

export const lazoMagnetico: Herramienta = {
  id: 'lazo-magnetico',
  nombre: 'Lazo magnético',
  tecla: 'L',
  icono: Magnet,
  cursor: 'crosshair',
  ayuda: 'Clic y sigue el borde. Clic fija un punto, Retroceso lo quita; doble clic, Intro o el primer punto cierran; Esc cancela.',
  opciones: [
    opcionModo, opcionCalado, opcionSuavizado,
    { tipo: 'numero', clave: 'anchura', etiqueta: 'Anchura', min: 1, max: 40, sufijo: 'px', porDefecto: 10 },
    { tipo: 'numero', clave: 'contraste', etiqueta: 'Contraste', min: 1, max: 100, sufijo: '%', porDefecto: 10 },
    { tipo: 'numero', clave: 'frecuencia', etiqueta: 'Frecuencia', min: 0, max: 100, porDefecto: 57 },
  ],
  alBajar(editor, e) {
    if (e.boton !== 0) return
    const p = { x: e.x, y: e.y }
    if (!iman) {
      const modo = modoDe(editor, 'lazo-magnetico', e)
      iman = {
        modo, anclas: [p], tramos: [], recorrido: [], vivo: [], cursor: p, abajo: true, altLibre: !e.alt,
        contorno: modo === 'reemplazar' && dentroDeSeleccion(editor.documento, e) ? arrastreDeContorno(editor, e) : null,
      }
      return editor.repintarVista()
    }
    iman.abajo = true
    if ((e.clics ?? 1) >= 2 || e.ctrl) return cerrarIman(editor, e.alt)
    if (sobreElPrimero(editor, contornoDe(iman), p)) return cerrarIman(editor, false)
    // Alt+clic: tramo recto. Un clic normal fija el camino actual hasta el puntero.
    const tramo = e.alt ? [p] : [...buscar(editor, iman.anclas[iman.anclas.length - 1], [...iman.recorrido, p], false)]
    fijarTramo(iman, tramo)
    iman.recorrido = []
    iman.cursor = p
    editor.repintarVista()
  },
  alMover(editor, e) {
    if (!iman) return
    if (!e.alt) iman.altLibre = true
    if (iman.contorno) {
      iman.contorno.mover(e)
      return
    }
    // Alt+arrastrar: a mano alzada, sin imán.
    if (e.alt && iman.altLibre) {
      fijarTramo(iman, [{ x: e.x, y: e.y }])
      iman.recorrido = []
      iman.cursor = { x: e.x, y: e.y }
      return editor.repintarVista()
    }
    seguir(editor, e)
  },
  alPasar(editor, e) {
    if (iman) seguir(editor, e)
  },
  alSubir() {
    if (!iman) return
    iman.abajo = false
    const { contorno } = iman
    if (!contorno) return
    if (contorno.movido) {
      iman = null
      contorno.soltar()
    } else {
      contorno.cancelar()
      iman.contorno = null
    }
  },
  alTecla(editor, e) {
    if (!iman) return false
    if (e.key === 'Enter') cerrarIman(editor, false)
    else if (e.key === 'Escape') this.alSalir!(editor)
    else if (e.key === 'Backspace' || e.key === 'Delete') {
      iman.anclas.pop()
      iman.tramos.pop()
      if (!iman.anclas.length) iman = null
      else {
        iman.recorrido = [iman.cursor]
        iman.vivo = []
      }
      editor.repintarVista()
    } else return false
    return true
  },
  enCurso: () => !!iman,
  alCancelar(editor) { this.alSalir!(editor) },
  alSalir(editor) {
    iman?.contorno?.cancelar()
    iman = null
    editor.repintarVista()
  },
  dibujarGuia(g, editor, vista) {
    if (!iman || iman.contorno) return
    g.save()
    trazar(g, vista, [...contornoDe(iman), ...iman.vivo])
    iman.anclas.forEach((p) => marcar(g, vista, p, 5))
    if (sobreElPrimero(editor, contornoDe(iman), iman.cursor)) senalDeCierre(g, vista, iman.anclas[0], iman.cursor)
    // La anchura de búsqueda, alrededor del puntero.
    const c = enPantalla(vista, iman.cursor)
    g.strokeStyle = 'rgba(255,255,255,0.6)'
    g.lineWidth = 1
    g.beginPath()
    g.arc(c.x, c.y, (editor.opciones['lazo-magnetico'].anchura as number) * vista.escala, 0, Math.PI * 2)
    g.stroke()
    g.restore()
  },
}
