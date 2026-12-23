export const LADO_MAXIMO = 8192
export const PIXELES_MAXIMOS = 40_000_000

export function crearLienzo(ancho: number, alto: number): HTMLCanvasElement {
  const lienzo = document.createElement('canvas')
  lienzo.width = Math.max(1, Math.round(ancho))
  lienzo.height = Math.max(1, Math.round(alto))
  return lienzo
}

export function contexto(lienzo: HTMLCanvasElement, lectura = false): CanvasRenderingContext2D {
  const g = lienzo.getContext('2d', lectura ? { willReadFrequently: true } : undefined)
  if (!g) throw new Error('El navegador no pudo crear el lienzo. Puede que falte memoria.')
  return g
}

/** Devuelve un mensaje de error si las medidas no se admiten, o null. */
export function errorDeMedidas(ancho: number, alto: number): string | null {
  if (!Number.isInteger(ancho) || !Number.isInteger(alto) || ancho < 1 || alto < 1) {
    return 'El ancho y el alto deben ser números enteros mayores que cero.'
  }
  if (ancho > LADO_MAXIMO || alto > LADO_MAXIMO || ancho * alto > PIXELES_MAXIMOS) {
    return `La imagen es demasiado grande (${ancho} × ${alto}). El máximo es ${LADO_MAXIMO} píxeles por lado y ${PIXELES_MAXIMOS / 1e6} megapíxeles.`
  }
  return null
}
