// Pasos puros que acompañan a un filtro: mezclar con la selección e histograma.

/** Lerp en color premultiplicado entre el original y el filtrado según la máscara. */
export function mezclarConMascara(original: Uint8ClampedArray, filtrado: Uint8ClampedArray, mascara: Uint8Array): Uint8ClampedArray {
  const salida = new Uint8ClampedArray(original)
  for (let i = 0, p = 0; i < mascara.length; i++, p += 4) {
    const m = mascara[i] / 255
    if (!m) continue
    if (m === 1) {
      salida[p] = filtrado[p]
      salida[p + 1] = filtrado[p + 1]
      salida[p + 2] = filtrado[p + 2]
      salida[p + 3] = filtrado[p + 3]
      continue
    }
    const ao = original[p + 3] * (1 - m), af = filtrado[p + 3] * m
    const a = ao + af
    for (let c = p; c < p + 3; c++) salida[c] = a ? (original[c] * ao + filtrado[c] * af) / a : 0
    salida[p + 3] = a
  }
  return salida
}

export interface Histograma { rgb: Uint32Array; r: Uint32Array; g: Uint32Array; b: Uint32Array }

/** Cuenta los píxeles no transparentes (y seleccionados); `rgb` suma los tres canales. */
export function histograma(datos: Uint8ClampedArray, mascara?: Uint8Array): Histograma {
  const h = { rgb: new Uint32Array(256), r: new Uint32Array(256), g: new Uint32Array(256), b: new Uint32Array(256) }
  for (let p = 0; p < datos.length; p += 4) {
    if (!datos[p + 3] || (mascara && !mascara[p / 4])) continue
    h.r[datos[p]]++
    h.g[datos[p + 1]]++
    h.b[datos[p + 2]]++
  }
  for (let v = 0; v < 256; v++) h.rgb[v] = h.r[v] + h.g[v] + h.b[v]
  return h
}
