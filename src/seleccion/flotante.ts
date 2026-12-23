// Contenido seleccionado que se desplaza con la herramienta Mover.
import { actualizarCapa, capaActiva } from '../capas/operaciones.ts'
import { copiaEditable } from '../capas/composicion.ts'
import { marcarCambio } from '../capas/cambios.ts'
import { contexto, crearLienzo } from '../nucleo/lienzo.ts'
import { unirRect } from '../nucleo/geometria.ts'
import { desplazar, limites } from './mascara.ts'
import { lienzoDeSeleccion } from './lienzo.ts'
import type { Documento } from '../nucleo/tipos.ts'

export interface Flotante {
  /** Documento provisional con el contenido desplazado (la máscara no cambia aún). */
  previa(dx: number, dy: number): Documento
  /** Documento definitivo, con la selección desplazada también. */
  final(dx: number, dy: number): Documento
}

/** Con `copiar`, lo seleccionado se duplica: en la capa no queda hueco. */
export function crearFlotante(doc: Documento, copiar = false): Flotante | null {
  const seleccion = doc.seleccion
  if (!seleccion) return null
  const capa = capaActiva(doc)
  const editable = copiaEditable(capa, doc)
  if (!editable) return null
  const mascara = lienzoDeSeleccion(seleccion)
  const r = limites(seleccion)

  // Lo seleccionado, recortado a su rectángulo.
  const trozo = crearLienzo(r.ancho, r.alto)
  const gt = contexto(trozo)
  gt.drawImage(editable.lienzo, editable.x - r.x, editable.y - r.y)
  gt.globalCompositeOperation = 'destination-in'
  gt.drawImage(mascara, -r.x, -r.y)

  // La capa con el hueco.
  const base = editable.lienzo
  const gb = contexto(base)
  gb.globalCompositeOperation = 'destination-out'
  if (!copiar) gb.drawImage(mascara, -editable.x, -editable.y)

  const dibujar = (lienzo: HTMLCanvasElement, x: number, y: number, dx: number, dy: number) => {
    const g = contexto(lienzo)
    g.clearRect(0, 0, lienzo.width, lienzo.height)
    g.drawImage(base, editable.x - x, editable.y - y)
    // Sin desplazar, sumar reconstruye exactamente los bordes suavizados.
    g.globalCompositeOperation = dx === 0 && dy === 0 && !copiar ? 'lighter' : 'source-over'
    g.drawImage(trozo, r.x + dx - x, r.y + dy - y)
    g.globalCompositeOperation = 'source-over'
  }

  const provisional = crearLienzo(base.width, base.height)
  return {
    previa(dx, dy) {
      dibujar(provisional, editable.x, editable.y, dx, dy)
      marcarCambio(provisional)
      return actualizarCapa(doc, capa.id, { lienzo: provisional, x: editable.x, y: editable.y, texto: undefined })
    },
    final(dx, dy) {
      const zona = unirRect(
        { x: editable.x, y: editable.y, ancho: base.width, alto: base.height },
        { ...r, x: r.x + dx, y: r.y + dy },
      )
      const lienzo = crearLienzo(zona.ancho, zona.alto)
      dibujar(lienzo, zona.x, zona.y, dx, dy)
      return {
        ...actualizarCapa(doc, capa.id, { lienzo, x: zona.x, y: zona.y, texto: undefined }),
        seleccion: desplazar(seleccion, dx, dy),
      }
    },
  }
}
