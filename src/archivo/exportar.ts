import { aplanar } from '../capas/composicion.ts'
import type { Documento } from '../nucleo/tipos.ts'

export const FORMATOS = {
  png: { mime: 'image/png', nombre: 'PNG', extension: 'png', conCalidad: false },
  jpg: { mime: 'image/jpeg', nombre: 'JPG', extension: 'jpg', conCalidad: true },
  webp: { mime: 'image/webp', nombre: 'WEBP', extension: 'webp', conCalidad: true },
} as const

export type Formato = keyof typeof FORMATOS

export function nombreLimpio(nombre: string): string {
  return nombre.trim().replace(/[\\/:*?"<>|]+/g, '-').replace(/\.(png|jpe?g|webp|psd|json)$/i, '') || 'larptoshop'
}

export function nombreDeArchivo(nombre: string, formato: Formato): string {
  return `${nombreLimpio(nombre)}.${FORMATOS[formato].extension}`
}

export async function generarImagen(doc: Documento, formato: Formato, calidad: number): Promise<Blob> {
  const { mime, nombre } = FORMATOS[formato]
  // JPG no admite transparencia: se aplana sobre blanco.
  const lienzo = aplanar(doc, formato === 'jpg' ? '#ffffff' : undefined)
  const blob = await new Promise<Blob | null>((ok) => lienzo.toBlob(ok, mime, calidad))
  if (!blob) throw new Error('No se pudo generar la imagen. Puede que sea demasiado grande.')
  // Algunos navegadores devuelven PNG en silencio si no saben codificar el formato.
  if (blob.type !== mime) throw new Error(`Este navegador no puede exportar en ${nombre}. Elige otro formato.`)
  return blob
}

export function descargar(blob: Blob, nombre: string): void {
  const url = URL.createObjectURL(blob)
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = nombre
  enlace.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
