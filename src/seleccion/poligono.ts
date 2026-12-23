import type { Punto } from '../nucleo/tipos.ts'

/** El punto a la misma distancia, con el ángulo desde `origen` llevado a múltiplos de 45°. */
export function limitarAngulo(origen: Punto, p: Punto): Punto {
  const dx = p.x - origen.x, dy = p.y - origen.y
  const paso = Math.PI / 4
  const a = Math.round(Math.atan2(dy, dx) / paso) * paso
  const largo = dx * Math.cos(a) + dy * Math.sin(a)
  return { x: origen.x + largo * Math.cos(a), y: origen.y + largo * Math.sin(a) }
}
