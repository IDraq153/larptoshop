// Paso entre coordenadas de pantalla y de documento, con la vista quizá girada:
// pantalla = R(ángulo) · (documento · escala) + (x, y).
import { ESCALA_MAX, ESCALA_MIN } from './geometria.ts'
import type { Punto, Rect, Vista } from './tipos.ts'

export function girar(p: Punto, grados: number): Punto {
  if (!grados) return { x: p.x, y: p.y }
  const r = (grados * Math.PI) / 180
  const cos = Math.cos(r), sin = Math.sin(r)
  return { x: p.x * cos - p.y * sin, y: p.x * sin + p.y * cos }
}

export function aPantalla(v: Vista, p: Punto): Punto {
  const q = girar({ x: p.x * v.escala, y: p.y * v.escala }, v.angulo ?? 0)
  return { x: q.x + v.x, y: q.y + v.y }
}

export function aDocumento(v: Vista, p: Punto): Punto {
  const q = girar({ x: p.x - v.x, y: p.y - v.y }, -(v.angulo ?? 0))
  return { x: q.x / v.escala, y: q.y / v.escala }
}

/** Gira la vista dejando quieto el punto de pantalla `centro`. */
export function conAngulo(v: Vista, angulo: number, centro: Punto): Vista {
  const a = ((((angulo + 180) % 360) + 360) % 360) - 180
  const d = girar({ x: v.x - centro.x, y: v.y - centro.y }, a - (v.angulo ?? 0))
  return { escala: v.escala, x: centro.x + d.x, y: centro.y + d.y, ...(a && { angulo: a }) }
}

/** Coloca el punto `p` del documento en el punto `en` de la pantalla a la escala dada. */
export function centrarEn(v: Vista, escala: number, p: Punto, en: Punto): Vista {
  const e = Math.min(ESCALA_MAX, Math.max(ESCALA_MIN, escala))
  const q = girar({ x: p.x * e, y: p.y * e }, v.angulo ?? 0)
  return { ...v, escala: e, x: en.x - q.x, y: en.y - q.y }
}

/** Vista que muestra el documento entero y centrado (sin pasar del 100 %). */
export function ajustarVista(v: Vista, doc: { ancho: number; alto: number }, area: { ancho: number; alto: number }): Vista {
  const r = ((v.angulo ?? 0) * Math.PI) / 180
  const cos = Math.abs(Math.cos(r)), sin = Math.abs(Math.sin(r))
  const w = doc.ancho * cos + doc.alto * sin, h = doc.ancho * sin + doc.alto * cos
  const escala = Math.max(0.02, Math.min(1, (area.ancho - 48) / w, (area.alto - 48) / h))
  const nueva = centrarEn(v, escala, { x: doc.ancho / 2, y: doc.alto / 2 }, { x: area.ancho / 2, y: area.alto / 2 })
  return v.angulo ? nueva : { ...nueva, x: Math.round(nueva.x), y: Math.round(nueva.y) }
}

/** Amplía hasta que el rectángulo de pantalla arrastrado llene el área. */
export function ampliarZona(v: Vista, r: Rect, area: { ancho: number; alto: number }): Vista {
  const centro = aDocumento(v, { x: r.x + r.ancho / 2, y: r.y + r.alto / 2 })
  const f = Math.min(area.ancho / r.ancho, area.alto / r.alto)
  return centrarEn(v, v.escala * f, centro, { x: area.ancho / 2, y: area.alto / 2 })
}
