// Atajos personalizados: reglas puras, persistencia y el estado vigente.
// No importa el registro de comandos (este se apunta aquí) para evitar ciclos.
import { atajoLegible } from './atajos.ts'
import { grupoDe } from '../herramientas/grupos.ts'

export interface Definicion { readonly id: string; readonly teclas?: readonly string[]; readonly nativo?: boolean }
export type Personalizados = Readonly<Record<string, readonly string[]>>
export type Almacen = Pick<Storage, 'getItem' | 'setItem'>

export const CLAVE_ATAJOS = 'larptoshop.atajos'
const MAX_TECLAS = 4

/** Parejas que pueden compartir atajo porque cada una actúa en un contexto distinto. */
const COMPARTIDOS: readonly (readonly [string, string])[] = [['seleccion.borrar', 'capa.borrar']]
/** Las variantes de un mismo botón comparten letra: gana la última usada. */
function mismoGrupo(a: string, b: string): boolean {
  const de = (id: string) => (id.startsWith('herramienta.') ? grupoDe(id.slice('herramienta.'.length)) : undefined)
  const grupo = de(a)
  return !!grupo?.letra && grupo === de(b)
}
const compartible = (a: string, b: string) =>
  COMPARTIDOS.some(([x, y]) => (x === a && y === b) || (x === b && y === a)) || mismoGrupo(a, b)

const FORMA = /^(Ctrl\+)?(Alt\+)?(Shift\+)?(\S|F([1-9]|1[0-2])|Delete|Backspace|Insert|Home|End|PageUp|PageDown|Arrow(Up|Down|Left|Right)|Escape|Tab|Enter|Space)$/

/** Explica por qué una combinación no se puede asignar, o devuelve null. */
export function motivoNoAsignable(tecla: string): string | null {
  const partes = FORMA.exec(tecla)
  const final = partes?.[4]
  if (!final || (final.length === 1 && final !== final.toUpperCase())) return 'Esa tecla no se puede usar como atajo.'
  if (['Escape', 'Tab', 'Enter', 'Space'].includes(final)) return 'Esc, Tab, Intro y Espacio tienen funciones fijas.'
  if (final.startsWith('Arrow') && !partes[1] && !partes[2]) return 'Las flechas sin Ctrl ni Alt mueven la capa y navegan por los controles.'
  if (tecla === 'Ctrl+V') return 'Ctrl+V queda reservado para pegar.'
  return null
}

/** Combinaciones que el navegador no suele entregar a la página. */
export function avisoReservado(tecla: string): string | null {
  return /^Ctrl\+(Shift\+)?[NTW]$|^Ctrl\+(PageUp|PageDown)$|^(F11|F12)$/.test(tecla)
    ? `El navegador suele reservar ${atajoLegible(tecla)}: puede que no llegue a la aplicación.`
    : null
}

/** Atajos vigentes de cada definición. Lo personalizado gana a lo que venía por defecto. */
export function resolver(defs: readonly Definicion[], pers: Personalizados): Map<string, string[]> {
  const usadas = new Map<string, string[]>()
  const libre = (id: string, t: string) => (usadas.get(t) ?? []).every((otro) => compartible(id, otro))
  const mapa = new Map<string, string[]>()
  const tomar = (id: string, teclas: readonly string[]) => {
    const validas = teclas.filter((t) => libre(id, t))
    validas.forEach((t) => usadas.set(t, [...(usadas.get(t) ?? []), id]))
    mapa.set(id, validas)
  }
  for (const d of defs) if (!d.nativo && Object.hasOwn(pers, d.id)) tomar(d.id, pers[d.id])
  for (const d of defs) {
    if (mapa.has(d.id)) continue
    // Los nativos no son configurables ni compiten con nadie.
    if (d.nativo) mapa.set(d.id, [...(d.teclas ?? [])])
    else tomar(d.id, d.teclas ?? [])
  }
  return mapa
}

/** Comandos que ya usan la tecla y no pueden compartirla con `id`. */
export function conflictos(defs: readonly Definicion[], pers: Personalizados, id: string, tecla: string): string[] {
  const mapa = resolver(defs, pers)
  return defs.filter((d) => !d.nativo && d.id !== id && !compartible(id, d.id) && mapa.get(d.id)!.includes(tecla)).map((d) => d.id)
}

const mismas = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((t, i) => t === b[i])

/** Guarda solo lo que difiere de los valores por defecto. */
function con(defs: readonly Definicion[], pers: Personalizados, id: string, teclas: readonly string[]): Personalizados {
  const { [id]: _, ...resto } = pers
  const def = defs.find((d) => d.id === id)
  return def && !mismas(def.teclas ?? [], teclas) ? { ...resto, [id]: teclas } : resto
}

/** Da las teclas a `id` y se las quita a quien las tuviera. */
export function asignar(defs: readonly Definicion[], pers: Personalizados, id: string, teclas: readonly string[]): Personalizados {
  const mapa = resolver(defs, pers)
  let nuevo = pers
  for (const otro of new Set(teclas.flatMap((t) => conflictos(defs, pers, id, t)))) {
    nuevo = con(defs, nuevo, otro, mapa.get(otro)!.filter((t) => !teclas.includes(t)))
  }
  return con(defs, nuevo, id, teclas)
}

export function restablecer(defs: readonly Definicion[], pers: Personalizados, id: string): Personalizados {
  return asignar(defs, pers, id, defs.find((d) => d.id === id)?.teclas ?? [])
}

/** Lee lo guardado. Es entrada no fiable: lo que no encaje se ignora. */
export function leer(texto: string | null, defs: readonly Definicion[]): Personalizados {
  if (!texto || texto.length > 100_000) return {}
  let dato: unknown
  try {
    dato = JSON.parse(texto)
  } catch {
    return {}
  }
  const atajos = (dato as { version?: unknown; atajos?: unknown } | null)
  if (!atajos || atajos.version !== 1 || typeof atajos.atajos !== 'object' || !atajos.atajos) return {}
  const salida: Record<string, string[]> = {}
  for (const d of defs) {
    if (d.nativo || !Object.hasOwn(atajos.atajos, d.id)) continue
    const teclas: unknown = (atajos.atajos as Record<string, unknown>)[d.id]
    if (!Array.isArray(teclas) || teclas.length > MAX_TECLAS) continue
    if (!teclas.every((t): t is string => typeof t === 'string' && motivoNoAsignable(t) === null)) continue
    salida[d.id] = [...new Set(teclas)]
  }
  return salida
}

export function cargar(almacen: Almacen | null, defs: readonly Definicion[]): Personalizados {
  try {
    return leer(almacen?.getItem(CLAVE_ATAJOS) ?? null, defs)
  } catch {
    return {}
  }
}

/** Devuelve false si no se pudo guardar (almacenamiento bloqueado o lleno). */
export function guardar(almacen: Almacen | null, pers: Personalizados): boolean {
  try {
    if (!almacen) return false
    almacen.setItem(CLAVE_ATAJOS, JSON.stringify({ version: 1, atajos: pers }))
    return true
  } catch {
    return false
  }
}

// ---- Estado vigente ----
function almacenDelNavegador(): Almacen | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

let definiciones: readonly Definicion[] = []
let personalizados: Personalizados = {}
let mapa = new Map<string, string[]>()

export function registrarDefiniciones(defs: readonly Definicion[], almacen = almacenDelNavegador()): void {
  definiciones = defs
  personalizados = cargar(almacen, defs)
  mapa = resolver(defs, personalizados)
}

export const atajosPersonalizados = () => personalizados

export function fijarAtajos(pers: Personalizados, almacen = almacenDelNavegador()): boolean {
  personalizados = pers
  mapa = resolver(definiciones, pers)
  return guardar(almacen, pers)
}

export const teclasDe = (id: string): readonly string[] => mapa.get(id) ?? []

/** «Deshacer (Ctrl+Z)», o solo el texto si no tiene atajo. */
export function conTecla(texto: string, id: string): string {
  const t = teclasDe(id)[0]
  return t ? `${texto} (${atajoLegible(t)})` : texto
}

export function avisoTextoPixeles(): string {
  const t = teclasDe('edicion.deshacer')[0]
  return `La capa de texto se convirtió en píxeles. Puedes deshacerlo${t ? ` con ${atajoLegible(t)}` : ''}.`
}
