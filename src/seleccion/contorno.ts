import type { Seleccion } from './mascara.ts'

/**
 * Borde de la selección a resolución de pantalla: 1 en los píxeles interiores
 * (≥ 128) con algún vecino exterior. Un punto (X, Y) del documento cae en la
 * pantalla en (X·escala + x, Y·escala + y). El coste depende del área visible,
 * no de lo enrevesada que sea la selección.
 */
export function contornoEnPantalla(
  s: Seleccion, escala: number, x: number, y: number, ancho: number, alto: number, angulo = 0,
): Uint8Array {
  // Con la vista girada no hay columnas fijas: cada píxel se lleva al documento.
  const rad = (angulo * Math.PI) / 180
  const cos = Math.cos(rad), sin = Math.sin(rad)
  // Columna del documento que corresponde a cada columna de pantalla (-1 fuera).
  const columnas = new Int32Array(ancho + 2)
  for (let i = 0; i < columnas.length; i++) {
    const c = Math.floor((i - 0.5 - x) / escala)
    columnas[i] = c >= 0 && c < s.ancho ? c : -1
  }
  const fila = (j: number, salida: Uint8Array<ArrayBuffer>) => {
    if (angulo) {
      for (let i = 0; i < salida.length; i++) {
        const px = i - 0.5 - x, py = j + 0.5 - y
        const c = Math.floor((px * cos + py * sin) / escala), f = Math.floor((py * cos - px * sin) / escala)
        salida[i] = c >= 0 && f >= 0 && c < s.ancho && f < s.alto && s.datos[f * s.ancho + c] >= 128 ? 1 : 0
      }
      return salida
    }
    const f = Math.floor((j + 0.5 - y) / escala)
    if (f < 0 || f >= s.alto) return salida.fill(0)
    for (let i = 0; i < salida.length; i++) {
      salida[i] = columnas[i] >= 0 && s.datos[f * s.ancho + columnas[i]] >= 128 ? 1 : 0
    }
    return salida
  }

  const borde = new Uint8Array(ancho * alto)
  // Tres filas en ventana deslizante, con una columna de margen a cada lado.
  let arriba = fila(-1, new Uint8Array(ancho + 2))
  let centro = fila(0, new Uint8Array(ancho + 2))
  let abajo = new Uint8Array(ancho + 2)
  for (let j = 0; j < alto; j++) {
    fila(j + 1, abajo)
    for (let i = 1; i <= ancho; i++) {
      if (centro[i] && !(centro[i - 1] && centro[i + 1] && arriba[i] && abajo[i])) borde[j * ancho + i - 1] = 1
    }
    ;[arriba, centro, abajo] = [centro, abajo, arriba]
  }
  return borde
}
