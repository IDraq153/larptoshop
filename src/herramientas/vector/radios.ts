// Controles de las esquinas de un rectángulo «vivo», para redondearlo en el lienzo.
import { trazadoDeFigura, type Figura, type Radios } from '../../trazado/figuras.ts'
import { conForma, destinoActual } from '../../trazado/vectores.ts'
import { motivoNoEditable } from '../../capas/operaciones.ts'
import type { Editor } from '../../nucleo/editor.ts'
import type { Capa, Documento, Punto, Vista } from '../../nucleo/tipos.ts'

type Rectangulo = Extract<Figura, { tipo: 'rectangulo' }>

export function rectanguloVivo(doc: Documento): { capa: Capa; figura: Rectangulo } | null {
  const d = destinoActual(doc)
  if (d?.tipo !== 'forma') return null
  const capa = doc.capas.find((c) => c.id === d.capaId)!
  const figura = capa.forma?.figura
  return figura?.tipo === 'rectangulo' && !motivoNoEditable(capa, doc.capas) ? { capa, figura } : null
}

// Sentido hacia dentro de cada esquina (arriba izq., arriba der., abajo der., abajo izq.).
const DENTRO: readonly [number, number][] = [[1, 1], [-1, 1], [-1, -1], [1, -1]]
const esquina = (f: Rectangulo, i: number): Punto => ({ x: f.caja.x + (i === 1 || i === 2 ? f.caja.ancho : 0), y: f.caja.y + (i >= 2 ? f.caja.alto : 0) })

function puntoDeControl(f: Rectangulo, i: number, escala: number): Punto {
  const tope = Math.min(f.caja.ancho, f.caja.alto) / 2
  const d = Math.min(tope, Math.max(f.radios[i], 14 / escala))
  const e = esquina(f, i)
  return { x: e.x + DENTRO[i][0] * d, y: e.y + DENTRO[i][1] * d }
}

export interface RadioTocado { capaId: string; esquina: number }

export function radioEn(editor: Editor, p: Punto): RadioTocado | null {
  const r = rectanguloVivo(editor.documento)
  if (!r || Math.min(r.figura.caja.ancho, r.figura.caja.alto) * editor.vista.escala < 40) return null
  const i = [0, 1, 2, 3].find((k) => {
    const c = puntoDeControl(r.figura, k, editor.vista.escala)
    return Math.hypot(c.x - p.x, c.y - p.y) * editor.vista.escala <= 6
  })
  return i === undefined ? null : { capaId: r.capa.id, esquina: i }
}

export function dibujarRadios(g: CanvasRenderingContext2D, editor: Editor, v: Vista): void {
  const r = rectanguloVivo(editor.visible)
  if (!r || Math.min(r.figura.caja.ancho, r.figura.caja.alto) * v.escala < 40) return
  g.save()
  g.strokeStyle = '#3f8fff'
  g.fillStyle = '#ffffff'
  g.lineWidth = 1
  for (let i = 0; i < 4; i++) {
    const c = puntoDeControl(r.figura, i, v.escala)
    for (const radio of [4, 1.5]) {
      g.beginPath()
      g.arc(c.x * v.escala + v.x, c.y * v.escala + v.y, radio, 0, Math.PI * 2)
      if (radio === 4) g.fill()
      g.stroke()
    }
  }
  g.restore()
}

/** El documento con los radios del rectángulo cambiados. */
export function conRadios(doc: Documento, capaId: string, radios: Radios): Documento {
  return {
    ...doc,
    capas: doc.capas.map((c) => {
      if (c.id !== capaId || c.forma?.figura?.tipo !== 'rectangulo') return c
      const figura: Figura = { ...c.forma.figura, radios }
      return { ...c, ...conForma({ ...c.forma, figura, trazado: trazadoDeFigura(figura) }) }
    }),
  }
}

let activo: { toque: RadioTocado; doc: Documento; cambiado: boolean } | null = null

export const arrastrarRadio = {
  get activo() { return activo !== null },
  empezar(editor: Editor, toque: RadioTocado) { activo = { toque, doc: editor.documento, cambiado: false } },
  mover(editor: Editor, p: Punto & { alt: boolean }) {
    if (!activo) return
    const { toque, doc } = activo
    const figura = doc.capas.find((c) => c.id === toque.capaId)!.forma!.figura as Rectangulo
    const e = esquina(figura, toque.esquina)
    const [sx, sy] = DENTRO[toque.esquina]
    const tope = Math.min(figura.caja.ancho, figura.caja.alto) / 2
    const radio = Math.round(Math.min(tope, Math.max(0, ((p.x - e.x) * sx + (p.y - e.y) * sy) / 2)))
    // Con Alt solo cambia esa esquina.
    const radios = figura.radios.map((r, i) => (!p.alt || i === toque.esquina ? radio : r)) as unknown as Radios
    activo.cambiado = true
    editor.previsualizar(conRadios(doc, toque.capaId, radios))
  },
  soltar(editor: Editor) {
    const a = activo
    activo = null
    if (a?.cambiado && editor.previa) editor.confirmar('Redondear esquinas', editor.previa)
  },
  cancelar() { activo = null },
}
