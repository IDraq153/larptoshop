import { Move } from 'lucide-react'
import { duplicarCapas, moverContenido } from '../capas/operaciones.ts'
import { ancestros, subarbol, visibleEfectiva } from '../capas/arbol.ts'
import { unirRect } from '../nucleo/geometria.ts'
import { contexto, crearLienzo } from '../nucleo/lienzo.ts'
import { crearFlotante, type Flotante } from '../seleccion/flotante.ts'
import { limites } from '../seleccion/mascara.ts'
import { ajustarRect, type Objetivos } from '../imagen/alinear.ts'
import { objetivos, rectDeContenido, TOLERANCIA_IMAN } from './imanes.ts'
import type { Editor } from '../nucleo/editor.ts'
import type { Capa, Documento, Punto, Rect } from '../nucleo/tipos.ts'
import type { Herramienta } from './tipos.ts'

interface Estado {
  doc: Documento
  ids: readonly string[]
  inicio: Punto
  flotante: Flotante | null
  copia: boolean
  dx: number
  dy: number
  rect: Rect | null
  objetivos: Objetivos | null
  lineas: { x: number | null; y: number | null }
}

let estado: Estado | null = null

/** La capa de más arriba con algo pintado bajo el punto (o su grupo). */
export function capaBajo(doc: Documento, p: Punto, comoGrupo: boolean): Capa | null {
  const x = Math.floor(p.x), y = Math.floor(p.y)
  const punto = crearLienzo(1, 1)
  const g = contexto(punto, true)
  for (let i = doc.capas.length - 1; i >= 0; i--) {
    const c = doc.capas[i]
    if (c.tipo || !visibleEfectiva(doc.capas, c) || c.opacidad <= 0) continue
    if (x < c.x || y < c.y || x >= c.x + c.lienzo.width || y >= c.y + c.lienzo.height) continue
    g.clearRect(0, 0, 1, 1)
    g.drawImage(c.lienzo, c.x - x, c.y - y)
    if (g.getImageData(0, 0, 1, 1).data[3] < 16) continue
    const m = c.mascara
    if (m?.activa) {
      g.clearRect(0, 0, 1, 1)
      g.drawImage(m.lienzo, m.x - x, m.y - y)
      const dentro = x >= m.x && y >= m.y && x < m.x + m.lienzo.width && y < m.y + m.lienzo.height
      if ((dentro ? g.getImageData(0, 0, 1, 1).data[3] : m.fondo) < 16) continue
    }
    const grupos = ancestros(doc.capas, c.id)
    return comoGrupo && grupos.length ? grupos[grupos.length - 1] : c
  }
  return null
}

/** Rectángulo de lo que se movería: la selección o el contenido de las capas. */
export function rectDeMovimiento(doc: Documento, ids: readonly string[]): Rect | null {
  if (doc.seleccion) return limites(doc.seleccion)
  const rects = ids.flatMap((id) => subarbol(doc.capas, id)).map(rectDeContenido).filter((r): r is Rect => !!r)
  return rects.length ? rects.reduce(unirRect) : null
}

export const mover: Herramienta = {
  id: 'mover',
  nombre: 'Mover',
  tecla: 'V',
  icono: Move,
  cursor: 'move',
  ayuda: 'Arrastra la capa o lo seleccionado. Alt duplica; Ctrl invierte la selección automática. Flechas: 1 px; con Mayús, 10.',
  opciones: [
    { tipo: 'casilla', clave: 'auto', etiqueta: 'Selección automática', porDefecto: false },
    { tipo: 'lista', clave: 'autoTipo', etiqueta: 'de', porDefecto: 'capa', valores: [{ valor: 'capa', nombre: 'Capa' }, { valor: 'grupo', nombre: 'Grupo' }] },
    { tipo: 'casilla', clave: 'controles', etiqueta: 'Mostrar controles de transformación', porDefecto: false },
  ],
  alBajar(editor, e) {
    estado = null
    if (e.boton !== 0) return
    if (editor.opcion<boolean>('auto', 'mover') !== !!e.ctrl && !editor.seleccionRecorta) {
      const capa = capaBajo(editor.documento, e, editor.opcion<string>('autoTipo', 'mover') === 'grupo')
      if (!capa) return
      if (!editor.seleccionadas.includes(capa.id)) editor.seleccionarCapa(capa.id, true)
    }
    let doc = editor.documento
    // Con selección se mueven píxeles de la capa; sin ella, las capas elegidas enteras.
    // En una capa de forma la selección no recorta: se mueve entera.
    const recorta = editor.seleccionRecorta
    if (recorta ? !editor.puedeEditarActiva() : !editor.puedeMoverActiva()) return
    if (recorta && editor.mascaraObjetivo) return editor.avisar('Para mover lo seleccionado, elige la miniatura de la capa.')
    let ids = editor.seleccionadas
    const copia = e.alt
    // Alt+arrastrar duplica: las copias (o una copia de lo seleccionado) son las que se mueven.
    if (copia && !recorta) {
      const antes = new Set(doc.capas.map((c) => c.id))
      doc = duplicarCapas(doc, ids)
      const nuevas = doc.capas.filter((c) => !antes.has(c.id))
      const raices = nuevas.filter((c) => !nuevas.some((p) => p.id === c.padre))
      ids = raices.map((c) => c.id)
    }
    const flotante = recorta ? crearFlotante(doc, copia) : null
    if (recorta && !flotante) return editor.avisar('La capa está demasiado lejos del lienzo para mover la selección.')
    estado = {
      doc, ids, inicio: { x: e.x, y: e.y }, flotante, copia, dx: 0, dy: 0,
      rect: editor.ajusteMagnetico ? rectDeMovimiento(doc, ids) : null,
      objetivos: null, lineas: { x: null, y: null },
    }
    if (estado.rect) estado.objetivos = objetivos(editor, recorta ? [doc.activaId] : ids)
  },
  alMover(editor, e) {
    if (!estado) return
    let dx = Math.round(e.x - estado.inicio.x)
    let dy = Math.round(e.y - estado.inicio.y)
    // Con Mayús el movimiento se limita a un eje.
    if (e.mayus) {
      if (Math.abs(dx) > Math.abs(dy)) dy = 0
      else dx = 0
    }
    estado.lineas = { x: null, y: null }
    const { rect, objetivos: destino } = estado
    // Ctrl mientras se arrastra suelta el imán.
    if (rect && destino && !e.ctrl && (dx || dy)) {
      const a = ajustarRect({ ...rect, x: rect.x + dx, y: rect.y + dy }, destino, TOLERANCIA_IMAN / editor.vista.escala)
      if (!e.mayus || dx) {
        dx += Math.round(a.dx)
        estado.lineas.x = a.lineaX
      }
      if (!e.mayus || dy) {
        dy += Math.round(a.dy)
        estado.lineas.y = a.lineaY
      }
    }
    const { doc, ids, flotante } = estado
    estado.dx = dx
    estado.dy = dy
    if (flotante) {
      editor.desfaseSeleccion = { x: dx, y: dy }
      editor.previsualizar(flotante.previa(dx, dy))
      return
    }
    editor.previsualizar(moverContenido(doc, ids, dx, dy))
  },
  alSubir(editor) {
    if (!estado) return
    const { flotante, dx, dy, copia } = estado
    estado = null
    if (flotante) {
      editor.desfaseSeleccion = null
      if (dx || dy) editor.confirmar(copia ? 'Duplicar selección' : 'Mover selección', flotante.final(dx, dy))
      else editor.descartarPrevia()
      return
    }
    if (editor.previa && (dx || dy)) editor.confirmar(copia ? 'Duplicar y mover' : 'Mover capa', editor.previa)
    else editor.descartarPrevia()
  },
  alCancelar() { estado = null },
  dibujarGuia(g, editor: Editor, vista) {
    const doc = editor.visible
    g.save()
    if (estado) {
      // Guías inteligentes: la línea a la que se ha pegado.
      g.strokeStyle = '#ff4fd8'
      g.lineWidth = 1
      g.beginPath()
      if (estado.lineas.x !== null) {
        const x = estado.lineas.x * vista.escala + vista.x
        g.moveTo(x, vista.y)
        g.lineTo(x, vista.y + doc.alto * vista.escala)
      }
      if (estado.lineas.y !== null) {
        const y = estado.lineas.y * vista.escala + vista.y
        g.moveTo(vista.x, y)
        g.lineTo(vista.x + doc.ancho * vista.escala, y)
      }
      g.stroke()
    } else if (editor.opcion<boolean>('controles', 'mover') && !editor.enGesto) {
      const r = rectDeMovimiento(editor.documento, editor.seleccionadas)
      if (r) {
        const x = r.x * vista.escala + vista.x, y = r.y * vista.escala + vista.y
        const w = r.ancho * vista.escala, h = r.alto * vista.escala
        g.strokeStyle = '#3f7fd6'
        g.lineWidth = 1
        g.strokeRect(x, y, w, h)
        g.fillStyle = '#ffffff'
        for (const [u, v] of [[0, 0], [0.5, 0], [1, 0], [1, 0.5], [1, 1], [0.5, 1], [0, 1], [0, 0.5]]) {
          g.fillRect(x + u * w - 3.5, y + v * h - 3.5, 7, 7)
          g.strokeRect(x + u * w - 3.5, y + v * h - 3.5, 7, 7)
        }
      }
    }
    g.restore()
  },
}
