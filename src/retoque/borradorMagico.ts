// Borrador mágico: como la varita, pero borra la región. Puro.

/** Resta del alfa la cobertura (0–255), con opacidad y dentro de la selección. */
export function borrarCobertura(datos: Uint8ClampedArray, cobertura: Uint8Array, opacidad: number, seleccion?: Uint8Array | null): boolean {
  let cambiado = false
  for (let i = 0; i < cobertura.length; i++) {
    const c = (cobertura[i] / 255) * opacidad * (seleccion ? seleccion[i] / 255 : 1)
    if (!c || !datos[i * 4 + 3]) continue
    datos[i * 4 + 3] = datos[i * 4 + 3] * (1 - c)
    cambiado = true
  }
  return cambiado
}
