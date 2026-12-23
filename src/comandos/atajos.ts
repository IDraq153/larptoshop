// Traducción de eventos de teclado a la notación «Ctrl+Shift+Z».
export interface Tecla {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  shiftKey: boolean
  altKey: boolean
  /** Tecla física, para los corchetes en teclados donde piden AltGr. */
  code?: string
}

export function atajoDeEvento(e: Tecla): string {
  let tecla = e.key.length === 1 ? e.key.toUpperCase() : e.key
  const ctrl = e.ctrlKey || e.metaKey
  if (tecla === '=') tecla = '+'
  // Con Mayús algunos teclados dan otro signo en la misma tecla.
  if (tecla === '{') tecla = '['
  else if (tecla === '}') tecla = ']'
  else if (tecla === ':' && ctrl) tecla = ';'
  if (!ctrl && !e.altKey && (e.code === 'BracketLeft' || e.code === 'BracketRight')) tecla = e.code === 'BracketLeft' ? '[' : ']'
  // En «+» y «-» Mayús depende de la distribución del teclado.
  const mayus = e.shiftKey && tecla !== '+' && tecla !== '-'
  return [ctrl && 'Ctrl', e.altKey && 'Alt', mayus && 'Shift', tecla].filter(Boolean).join('+')
}

/** Texto para mostrar al usuario. */
export function atajoLegible(atajo: string): string {
  return atajo.replace('Shift+', 'Mayús+').replace('Delete', 'Supr')
}
