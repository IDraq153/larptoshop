// Muestras de color añadidas, guardadas en el navegador.
import { leerHex } from './color.ts'

export const CLAVE_MUESTRAS = 'larptoshop.muestras'

/** Lo guardado es entrada no fiable: solo colores hexadecimales. */
export function validarMuestras(texto: string | null): string[] {
  if (!texto || texto.length > 2000) return []
  try {
    const datos: unknown = JSON.parse(texto)
    if (!Array.isArray(datos)) return []
    return datos.filter((c): c is string => typeof c === 'string' && leerHex(c) === c).slice(0, 60)
  } catch {
    return []
  }
}

export function leerMuestras(): string[] {
  try {
    return validarMuestras(globalThis.localStorage?.getItem(CLAVE_MUESTRAS) ?? null)
  } catch {
    return []
  }
}

export function guardarMuestras(muestras: readonly string[]): void {
  try {
    globalThis.localStorage?.setItem(CLAVE_MUESTRAS, JSON.stringify(muestras))
  } catch { /* sin almacenamiento se pierden al cerrar */ }
}
