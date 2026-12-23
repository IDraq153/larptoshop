// Convierte trazados en píxeles: máscaras (rellenos y combinación), contornos y
// el dibujo completo de una capa de forma.
import { contexto, crearLienzo, PIXELES_MAXIMOS } from '../nucleo/lienzo.ts'
import { tabla, TRAMOS } from '../nucleo/degradado.ts'
import { componentes, limites, segmentos, type Subtrazado, type Trazado } from './modelo.ts'
import type { Contorno, DatosForma, Relleno } from './tipos.ts'
import type { Mascara, Rect } from '../nucleo/tipos.ts'

const OPERACION: Record<string, GlobalCompositeOperation> = {
  unir: 'source-over', restar: 'destination-out', intersecar: 'destination-in', excluir: 'xor',
}

export function anadirAlCamino(g: CanvasRenderingContext2D | Path2D, s: Subtrazado): void {
  if (!s.anclas.length) return
  g.moveTo(s.anclas[0].x, s.anclas[0].y)
  for (const [, b, c, d] of segmentos(s)) g.bezierCurveTo(b.x, b.y, c.x, c.y, d.x, d.y)
  if (s.cerrado) g.closePath()
}

/** La cobertura del relleno (blanco con alfa) sobre el rectángulo dado. */
export function mascaraDeTrazado(trazado: Trazado, r: Rect): HTMLCanvasElement {
  const lienzo = crearLienzo(r.ancho, r.alto)
  const g = contexto(lienzo)
  const grupos = componentes(trazado)
  // Cada componente se rellena entero (par-impar) y se combina con lo acumulado.
  let auxiliar: HTMLCanvasElement | null = null
  grupos.forEach((indices, n) => {
    const camino = new Path2D()
    for (const i of indices) anadirAlCamino(camino, trazado[i])
    const op = n === 0 ? 'unir' : trazado[indices[0]].op ?? 'unir'
    let destino = g
    if (op !== 'unir') {
      auxiliar ??= crearLienzo(r.ancho, r.alto)
      destino = contexto(auxiliar)
      destino.setTransform(1, 0, 0, 1, 0, 0)
      destino.clearRect(0, 0, r.ancho, r.alto)
    }
    destino.setTransform(1, 0, 0, 1, -r.x, -r.y)
    destino.fillStyle = '#ffffff'
    destino.fill(camino, 'evenodd')
    destino.setTransform(1, 0, 0, 1, 0, 0)
    if (destino !== g) {
      g.globalCompositeOperation = OPERACION[op]
      g.drawImage(auxiliar!, 0, 0)
      g.globalCompositeOperation = 'source-over'
    }
  })
  return lienzo
}

export function rectEntero(r: Rect, margen = 0): Rect {
  const x = Math.floor(r.x - margen + 1e-6), y = Math.floor(r.y - margen + 1e-6)
  return { x, y, ancho: Math.max(1, Math.ceil(r.x + r.ancho + margen - 1e-6) - x), alto: Math.max(1, Math.ceil(r.y + r.alto + margen - 1e-6) - y) }
}

const demasiado = (r: Rect) => r.ancho > 16384 || r.alto > 16384 || r.ancho * r.alto > PIXELES_MAXIMOS * 2

/** Lo que el contorno puede sobresalir del trazado. */
export function margenDeContorno(c: Contorno | null): number {
  if (!c) return 1
  const fuera = c.posicion === 'exterior' ? c.grosor : c.posicion === 'centro' ? c.grosor / 2 : c.grosor / 2
  return Math.ceil(fuera * (c.union === 'miter' ? 4 : 1.5)) + 2
}

export function estiloDeRelleno(g: CanvasRenderingContext2D, relleno: Relleno, r: Rect): string | CanvasGradient | CanvasPattern | null {
  if (relleno.tipo === 'ninguno') return null
  if (relleno.tipo === 'color') return relleno.color
  if (relleno.tipo === 'motivo') return g.createPattern(relleno.lienzo, 'repeat')
  const lut = tabla(relleno.degradado, '#000000', '#ffffff')
  const d = relleno.degradado
  const posiciones = [...new Set([0, 1, ...d.colores.map((p) => p.pos), ...d.opacidades.map((p) => p.pos)])].sort((a, b) => a - b)
  const color = (t: number) => {
    const i = Math.round(t * (TRAMOS - 1)) * 4
    return `rgba(${Math.round(lut[i])},${Math.round(lut[i + 1])},${Math.round(lut[i + 2])},${lut[i + 3] / 255})`
  }
  const cx = r.x + r.ancho / 2, cy = r.y + r.alto / 2
  const rad = (-relleno.angulo * Math.PI) / 180
  const ux = Math.cos(rad), uy = Math.sin(rad)
  // Largo para que el degradado cubra la caja con ese ángulo.
  const medio = (Math.abs(r.ancho * ux) + Math.abs(r.alto * uy)) / 2 || 1
  let estilo: CanvasGradient
  if (relleno.forma === 'radial') estilo = g.createRadialGradient(cx, cy, 0, cx, cy, Math.hypot(r.ancho, r.alto) / 2 || 1)
  else if (relleno.forma === 'angular') estilo = g.createConicGradient(rad, cx, cy)
  else estilo = g.createLinearGradient(cx - ux * medio, cy - uy * medio, cx + ux * medio, cy + uy * medio)
  for (const t of posiciones) {
    if (relleno.forma === 'reflejado') {
      estilo.addColorStop(0.5 + t / 2, color(t))
      estilo.addColorStop(0.5 - t / 2, color(t))
    } else if (relleno.forma === 'angular') estilo.addColorStop(1 - t, color(t))
    else estilo.addColorStop(t, color(t))
  }
  return estilo
}

/** El contorno en un lienzo aparte; dentro y fuera se recortan con el relleno. */
function lienzoDeContorno(trazado: Trazado, c: Contorno, r: Rect): HTMLCanvasElement {
  const lienzo = crearLienzo(r.ancho, r.alto)
  const g = contexto(lienzo)
  const dibujar = (subs: readonly Subtrazado[], ancho: number) => {
    g.save()
    g.translate(-r.x, -r.y)
    g.beginPath()
    for (const s of subs) anadirAlCamino(g, s)
    g.strokeStyle = c.color
    g.lineWidth = ancho
    g.lineJoin = c.union
    g.miterLimit = 4
    g.lineCap = c.guiones === 'puntos' ? 'round' : c.remate
    if (c.guiones === 'guiones') g.setLineDash([c.grosor * 3, c.grosor * 2])
    else if (c.guiones === 'puntos') g.setLineDash([0, c.grosor * 2])
    g.stroke()
    g.restore()
  }
  const cerrados = trazado.filter((s) => s.cerrado), abiertos = trazado.filter((s) => !s.cerrado)
  if (c.posicion === 'centro' || !cerrados.length) dibujar(trazado, c.grosor)
  else {
    dibujar(cerrados, c.grosor * 2)
    g.globalCompositeOperation = c.posicion === 'interior' ? 'destination-in' : 'destination-out'
    g.drawImage(mascaraDeTrazado(trazado, r), 0, 0)
    g.globalCompositeOperation = 'source-over'
    // Un trazo abierto no tiene dentro ni fuera: va centrado.
    if (abiertos.length) dibujar(abiertos, c.grosor)
  }
  return lienzo
}

export interface Pixeles { lienzo: HTMLCanvasElement; x: number; y: number }

/** Los píxeles de una capa de forma. Lanza si saldría demasiado grande. */
export function dibujarForma(f: DatosForma): Pixeles {
  const caja = limites(f.trazado)
  if (!caja) return { lienzo: crearLienzo(1, 1), x: 0, y: 0 }
  const r = rectEntero(caja, margenDeContorno(f.contorno))
  if (demasiado(r)) throw new Error('La forma quedaría demasiado grande.')
  let lienzo: HTMLCanvasElement
  if (f.relleno.tipo === 'ninguno') lienzo = crearLienzo(r.ancho, r.alto)
  else {
    lienzo = mascaraDeTrazado(f.trazado, r)
    const g = contexto(lienzo)
    g.globalCompositeOperation = 'source-in'
    g.translate(-r.x, -r.y)
    g.fillStyle = estiloDeRelleno(g, f.relleno, rectEntero(caja))!
    g.fillRect(r.x, r.y, r.ancho, r.alto)
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.globalCompositeOperation = 'source-over'
  }
  if (f.contorno) contexto(lienzo).drawImage(lienzoDeContorno(f.trazado, f.contorno, r), 0, 0)
  return { lienzo, x: r.x, y: r.y }
}

/** La máscara vectorial como máscara de capa: fuera del trazado, oculto. */
export function rasterDeMascara(trazado: Trazado): Mascara {
  const caja = limites(trazado)
  const r = caja ? rectEntero(caja, 1) : { x: 0, y: 0, ancho: 1, alto: 1 }
  if (demasiado(r)) throw new Error('La máscara vectorial quedaría demasiado grande.')
  return { lienzo: mascaraDeTrazado(trazado, r), x: r.x, y: r.y, activa: true, fondo: 0 }
}
