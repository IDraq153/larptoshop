// Modos de fusión: la única tabla que relaciona el nombre visible, Canvas 2D y PSD.
import type { BlendMode } from 'ag-psd'

export type ModoFusion =
  | 'normal' | 'darken' | 'multiply' | 'color-burn' | 'lighten' | 'screen' | 'color-dodge' | 'overlay'
  | 'soft-light' | 'hard-light' | 'difference' | 'exclusion' | 'hue' | 'saturation' | 'color' | 'luminosity'

interface Modo { nombre: string; grupo: string; canvas: GlobalCompositeOperation; psd: BlendMode }

export const MODOS: Record<ModoFusion, Modo> = {
  'normal': { nombre: 'Normal', grupo: 'Normal', canvas: 'source-over', psd: 'normal' },
  'darken': { nombre: 'Oscurecer', grupo: 'Oscurecer', canvas: 'darken', psd: 'darken' },
  'multiply': { nombre: 'Multiplicar', grupo: 'Oscurecer', canvas: 'multiply', psd: 'multiply' },
  'color-burn': { nombre: 'Subexponer color', grupo: 'Oscurecer', canvas: 'color-burn', psd: 'color burn' },
  'lighten': { nombre: 'Aclarar', grupo: 'Aclarar', canvas: 'lighten', psd: 'lighten' },
  'screen': { nombre: 'Pantalla', grupo: 'Aclarar', canvas: 'screen', psd: 'screen' },
  'color-dodge': { nombre: 'Sobreexponer color', grupo: 'Aclarar', canvas: 'color-dodge', psd: 'color dodge' },
  'overlay': { nombre: 'Superponer', grupo: 'Contraste', canvas: 'overlay', psd: 'overlay' },
  'soft-light': { nombre: 'Luz suave', grupo: 'Contraste', canvas: 'soft-light', psd: 'soft light' },
  'hard-light': { nombre: 'Luz fuerte', grupo: 'Contraste', canvas: 'hard-light', psd: 'hard light' },
  'difference': { nombre: 'Diferencia', grupo: 'Comparación', canvas: 'difference', psd: 'difference' },
  'exclusion': { nombre: 'Exclusión', grupo: 'Comparación', canvas: 'exclusion', psd: 'exclusion' },
  'hue': { nombre: 'Tono', grupo: 'Color', canvas: 'hue', psd: 'hue' },
  'saturation': { nombre: 'Saturación', grupo: 'Color', canvas: 'saturation', psd: 'saturation' },
  'color': { nombre: 'Color', grupo: 'Color', canvas: 'color', psd: 'color' },
  'luminosity': { nombre: 'Luminosidad', grupo: 'Color', canvas: 'luminosity', psd: 'luminosity' },
}

export const LISTA_MODOS = Object.keys(MODOS) as ModoFusion[]
export const GRUPOS_MODOS = [...new Set(LISTA_MODOS.map((m) => MODOS[m].grupo))]

export function esModo(valor: unknown): valor is ModoFusion {
  return typeof valor === 'string' && Object.prototype.hasOwnProperty.call(MODOS, valor)
}
