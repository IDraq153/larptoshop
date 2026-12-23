// Lo que comparten las herramientas de selección: los cuatro modos, el acabado del
// borde, mover solo el contorno y el muestreo de la imagen.
import { Square, SquaresIntersect, SquaresSubtract, SquaresUnite } from 'lucide-react'
import { aplanar, aplanarCapa } from '../capas/composicion.ts'
import { capaActiva } from '../capas/operaciones.ts'
import { contexto } from '../nucleo/lienzo.ts'
import { combinar, desplazar, type ModoSeleccion, type Seleccion } from '../seleccion/mascara.ts'
import { acabar } from '../seleccion/modificar.ts'
import type { Editor } from '../nucleo/editor.ts'
import type { Documento, Punto } from '../nucleo/tipos.ts'
import type { DefOpcion, EventoPuntero } from './tipos.ts'

export const opcionModo: DefOpcion = {
  tipo: 'botones', clave: 'modo', etiqueta: 'Modo de selección', porDefecto: 'reemplazar',
  valores: [
    { valor: 'reemplazar', nombre: 'Nueva selección', icono: Square },
    { valor: 'sumar', nombre: 'Sumar a la selección (Mayús)', icono: SquaresUnite },
    { valor: 'restar', nombre: 'Restar de la selección (Alt)', icono: SquaresSubtract },
    { valor: 'intersecar', nombre: 'Intersecar con la selección (Mayús+Alt)', icono: SquaresIntersect },
  ],
}

export const opcionCalado: DefOpcion = { tipo: 'numero', clave: 'calado', etiqueta: 'Calar', min: 0, max: 250, sufijo: 'px', porDefecto: 0 }
export const opcionSuavizado: DefOpcion = { tipo: 'casilla', clave: 'suavizado', etiqueta: 'Suavizar', porDefecto: true }

/** Aplica calado y suavizado y combina con la selección actual según el modo. */
export function aplicarSeleccion(editor: Editor, id: string, forma: Seleccion | null, modo: ModoSeleccion, etiqueta: string): void {
  const o = editor.opciones[id]
  const nueva = acabar(forma, o.suavizado !== false, (o.calado as number) ?? 0)
  editor.fijarSeleccion(combinar(editor.documento.seleccion ?? null, nueva, modo), etiqueta)
  editor.repintarVista()
}

/** Verdadero si el punto está dentro de la selección. */
export function dentroDeSeleccion(doc: Documento, p: Punto): boolean {
  const x = Math.floor(p.x), y = Math.floor(p.y)
  return !!doc.seleccion && x >= 0 && y >= 0 && x < doc.ancho && y < doc.alto && doc.seleccion.datos[y * doc.ancho + x] >= 128
}

/** Arrastre que mueve solo el contorno de la selección. */
export function arrastreDeContorno(editor: Editor, e: EventoPuntero) {
  const inicio = { x: e.x, y: e.y }
  let dx = 0, dy = 0
  return {
    get movido() { return dx !== 0 || dy !== 0 },
    mover(q: EventoPuntero) {
      dx = Math.round(q.x - inicio.x)
      dy = Math.round(q.y - inicio.y)
      if (q.mayus) {
        if (Math.abs(dx) > Math.abs(dy)) dy = 0
        else dx = 0
      }
      editor.desfaseSeleccion = { x: dx, y: dy }
      editor.repintarVista()
    },
    soltar() {
      editor.desfaseSeleccion = null
      const s = editor.documento.seleccion
      if (s && (dx || dy)) editor.fijarSeleccion(desplazar(s, dx, dy), 'Mover contorno')
      editor.repintarVista()
    },
    cancelar() {
      editor.desfaseSeleccion = null
      editor.repintarVista()
    },
  }
}

const muestras = new WeakMap<Documento['capas'], Map<string, { lienzo: HTMLCanvasElement; datos?: ImageData }>>()

/** La imagen que miran las herramientas que buscan bordes; se guarda mientras no cambien las capas. */
export function muestraDeImagen(doc: Documento, todas: boolean): { lienzo: HTMLCanvasElement; completa(): ImageData } {
  let porDoc = muestras.get(doc.capas)
  if (!porDoc) muestras.set(doc.capas, (porDoc = new Map()))
  const clave = todas ? 'todas' : doc.activaId
  let m = porDoc.get(clave)
  if (!m) {
    const lienzo = todas ? aplanar(doc) : aplanarCapa(doc, capaActiva(doc))
    porDoc.set(clave, (m = { lienzo }))
  }
  const entrada = m
  return { lienzo: m.lienzo, completa: () => (entrada.datos ??= contexto(entrada.lienzo, true).getImageData(0, 0, doc.ancho, doc.alto)) }
}
